import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import { z, ZodError } from 'zod';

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
    //console.log(`${typeOfPage}-${pageNumber}.html already in cache`);
    return;
  }
  try {
    const response = await fetch(url, {
    headers: {
      "User-Agent": "webscraper/1.0(https://github.com/ItsDefinitelyNichi17/web-scraper)"
    },
    signal: AbortSignal.timeout(5000)
  })

    if(!response.ok) {
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }
    const text = await response.text();
    fs.writeFileSync(path.join(import.meta.dirname, `../cache/${typeOfPage}-${pageNumber}.html`), text);
    console.log(`${typeOfPage}-${pageNumber}.html downloaded`);
    sleep(500) // delay the fetch for half a second so the server wont overload
    return;
  } catch (e) {
    throw e;
  }
}

async function parseProductAddress(url: string, pageNumber: number) {
  const baseUrl = new Set<string>();
  const bookPageUrl = new Set<string>();

  let totalLinkfound = 0
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`)).toString();
  const $ = cheerio.load(html);
  $('h3 a').each((_, element) => { // these set are titles within ('h3 a') tags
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
  let result = {}
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/book-page-${pageNumber}.html`)).toString();
  if (!html) {
    console.log(`book-page-${pageNumber}.html not found`);
    return;
  }

  const $ = cheerio.load(html);
  $('.product_page').each((_, element) => {
    const title = $(element).find('.product_main h1').text();
    const product_url = url
    const price_text = $(element).find('.product_main .price_color').text();
    const price_gbp = parseFloat(price_text.replace('£', ''))
    const availability_text = $(element).find('.product_main .instock.availability').text().trim() as string
    const rating_text = $(element).find('.product_main .star-rating').attr('class')?.split(' ')[1] as string
    const description = $(element).find('#product_description + p').text().trim() as string === undefined || ''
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
  });
  try {
    const zodParsed = BookSchema.parse(result)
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
      fs.writeFileSync("output/error.json", JSON.stringify({ ...existingError, ErrorLogged: { reason: e.message, data: result }}, null, 2))
    } else {
      fs.writeFileSync("output/error.json", JSON.stringify({ ErrorLogged: { reason: e.message, data: result }}, null, 2)) // initialize the error.json
    }

    return
  }
}


try {
  if(!fs.existsSync("output/")) {
    fs.mkdirSync("output/", { recursive: true })
  }
  let url = "https://books.toscrape.com/catalogue/category/books_1/page-1.html";
  let records= []
  let accumulator = {
    urls: [] as { baseUrl: string[]; bookPageUrl: string[] }[],
    totalLinkfound: 0
  };
  let no_of_books = 1

  for (let i = 1; i <= 3; i++) {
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
} catch (e) {
  console.error(e);
}
