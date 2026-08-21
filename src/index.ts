import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import { z, ZodError } from 'zod';

interface Status {
  startTime: Date;
  duration: number;
  pages_fetched: number;
  cache_hits: number;
  valid_records: number;
  invalid_records: number;
  failed_pages: number;
}

let status: Status = {
  startTime: new Date(),
  duration: 0,
  pages_fetched: 0,
  cache_hits: 0,
  valid_records: 0,
  invalid_records: 0,
  failed_pages: 0,
}


const BookSchema = z.object({
  title: z.string(),
  product_url: z.string().url(),
  price_text: z.string(),
  price_gbp: z.number(),
  availability_text: z.string(),
  rating_text: z.string(),
  description: z.string().nullable(),
  source_page: z.string().url().nullable(),
  fetched_at: z.string().datetime(),
});

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function downloadPage(url: string, pageNumber: number, typeOfPage: string) {
  if(fs.existsSync(path.join(import.meta.dirname, `../cache/${typeOfPage}-${pageNumber}.html`))) {
    console.log(`${typeOfPage}-${pageNumber}.html already in cache`);
    status.cache_hits++;
    return;
  }
  try {
    const fetchFun = async () =>{
      try {
        const response = await fetch(url, {
          headers: {
            "User-Agent": "webscraper/1.0(https://github.com/ItsDefinitelyNichi17/web-scraper)"
          },
          signal: AbortSignal.timeout(5000)
        });
        return response;
      } catch (e) {
        return null;
      }
    }

    let response = await fetchFun();
    if (!response ||response.status >=500) {
      await sleep(500)
      response = await fetchFun();
    }
    if (!response) {
      console.log(`Failed to fetch: ${url}`)
      throw new Error(`Failed to fetch: ${url}`);
    }
    if(!response.ok) {
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }

    const text = await response.text();
    fs.writeFileSync(path.join(import.meta.dirname, `../cache/${typeOfPage}-${pageNumber}.html`), text);
    console.log(`${typeOfPage}-${pageNumber}.html downloaded`);
    await sleep(500) // delay the fetch for half a second so the server wont overload
    status.pages_fetched++;
    return;
  } catch (e) {
    status.failed_pages++
    console.log(e)
    return;
  }
}

async function parseProductAddress(url: string, pageNumber: number) {
  const baseUrl = new Set<string>();
  const bookPageUrl = new Set<string>();

  let totalLinkfound = 0
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`)).toString();
  const $ = cheerio.load(html);
  $('h3 a').each((_, element) => {
    const titleHref = $(element).attr('href') as string;
    const absUrl = new URL(titleHref, url).href; // merge the relative and the base URL to get the absolute URL
    baseUrl.add(url);
    bookPageUrl.add(absUrl);
    totalLinkfound++
  });
  const nextPage = $('.next a').attr('href') as string;
  return { baseUrl, bookPageUrl, totalLinkfound, nextPage }
}

function parseBookPageRecord(url: string, pageNumber: number, source_page_url?: string) {
  if(!fs.existsSync(path.join(import.meta.dirname, `../cache/book-page-${pageNumber}.html`))) {
    console.log(`book-page-${pageNumber}.html not found`);
    return;
  }
  let result = {}
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/book-page-${pageNumber}.html`)).toString();
  if (!html) {
    console.log(`book-page-${pageNumber}.html not found`);
    return;
  }
  const $ = cheerio.load(html);
  const element = $('.product_page')
  const title = $(element).find('.product_main h1').text();
  const product_url = url
  const price_text = $(element).find('.product_main .price_color').text();
  const price_gbp = parseFloat(price_text.replace('£', ''))
  const availability_text = $(element).find('.product_main .instock.availability').text().trim() as string
  const rating_text = $(element).find('.product_main .star-rating').attr('class')?.split(' ')[1] as string
  const description = $(element).find('#product_description + p').text().trim() as string === undefined
    ? null :
    $(element).find('#product_description + p').text() as string
    const source_page = !source_page_url ? null : source_page_url
    const fetched_at = new Date().toISOString()
    result =  {
      title : title,
      product_url : product_url,
      price_text: price_text,
      price_gbp: price_gbp,
      availability_text : availability_text,
      rating_text : rating_text,
      description : description,
      source_page : source_page,
      fetched_at : fetched_at,
    }

  try {
    const zodParsed = BookSchema.parse(result)
    status.valid_records++;
    return zodParsed;
  } catch (e) {
    if(!(e instanceof ZodError)) {
      console.log(e) // logs the error since if it is not a type of zod error
      throw e
    }
    if(!fs.existsSync("output/")) {
      fs.mkdirSync("output/", { recursive: true })
    }
    if(fs.existsSync("output/error.json")) { // if exist get the json data, append the new one, then insert
      const existingError = JSON.parse(fs.readFileSync("output/error.json").toString())
      fs.writeFileSync("output/error.json", JSON.stringify([...existingError, { reason: e.message, data: result }], null, 2))
    } else {
      fs.writeFileSync("output/error.json", JSON.stringify([{ reason: e.message, data: result }], null, 2)) // initialize the error.json
    }
    status.invalid_records++;
    return
  }
}

try {
  const startTime = new Date().getTime()
  if(!fs.existsSync("output/")) {
    fs.mkdirSync("output/", { recursive: true })
  }
  let url = "https://books.toscrape.com/catalogue/category/books_1/index.html";
  let records= []
  let accumulator = {
    urls: [] as { baseUrl: string[]; bookPageUrl: string[] }[],
    totalLinkfound: 0
  };
  let no_of_books = 1

  for (let i = 1; i <= 4; i++) {
    await downloadPage(url, i, "catalogue-page")
    const { nextPage, baseUrl, bookPageUrl, totalLinkfound } = await parseProductAddress(url, i)
    url = new URL(nextPage, url).href
    accumulator.urls.push({baseUrl: [...baseUrl], bookPageUrl: [...bookPageUrl]})
    accumulator.totalLinkfound += totalLinkfound
  }

  for (const link of accumulator.urls) {
    for (const bookPageUrl of link.bookPageUrl) {
      await downloadPage(bookPageUrl, no_of_books, "book-page");
      const result = parseBookPageRecord(bookPageUrl, no_of_books, link.baseUrl[0] as string);
      records.push(result);
      //console.log(result);
      no_of_books++
    }
  }
  console.log({
    cataloguePages: accumulator.urls.reduce((accumulator, currentObj) => accumulator + currentObj.baseUrl.length, 0),
    discoveredLinks: accumulator.totalLinkfound,
    uniqueLinks: accumulator.urls.reduce((accumulator, currentObj) => accumulator + currentObj.bookPageUrl.length, 0)
  })

  fs.writeFileSync("output/books.json", JSON.stringify({ bookRecords: records },  null, 2));
  fs.writeFileSync("output/booksLink.json", JSON.stringify(
    { booksLinks: accumulator.urls.map(elem => { return elem.bookPageUrl }).flat() }
    , null, 2))
  const endTime = new Date().getTime()
  status.duration = ((endTime - startTime) / 1000)
  if(fs.existsSync("output/run-report.json")) {
    const existingReport = JSON.parse(fs.readFileSync("output/run-report.json").toString())
    existingReport.push(status)
    fs.writeFileSync("output/run-report.json", JSON.stringify(existingReport, null, 2))
  } else {
    fs.writeFileSync("output/run-report.json", JSON.stringify([status], null, 2))
  }
} catch (e) {
  console.error(e);
}
