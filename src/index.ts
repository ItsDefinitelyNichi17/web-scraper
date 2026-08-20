import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function downloadPage(url: string, pageNumber: number, typeOfPage: string) {
  if(fs.existsSync(path.join(import.meta.dirname, `../cache/${typeOfPage}-${pageNumber}.html`))) {
    console.log(`${typeOfPage}-${pageNumber}.html already in cache`);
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
  const setLinks = new Set<[{ baseUrl: string }, { bookPageUrl: string }]>();
  let totalLinkfound = 0
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`)).toString();
  const $ = cheerio.load(html);
  $('h3 a').each((_, element) => { // these set are titles within ('h3 a') tags
    const titleHref = $(element).attr('href') as string;
    const absUrl = new URL(titleHref, url).href; // merge the relative and the base URL to get the absolute URL
    setLinks.add([{ baseUrl: url }, { bookPageUrl: absUrl }])
    totalLinkfound++
  });

  const nextPage = $('.next a').attr('href') as string;
  return { setLinks, totalLinkfound, nextPage }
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
    const product_relativeUrl = url
    const priceTxt = $(element).find('.price_color').text();
    const inStockAvailable = $(element).find('.product_main .instock.availability').text().trim() as string
    const star_rating = $(element).find('.product_main .star-rating').attr('class')?.split(' ')[1] as string
    const product_description = $(element).find('#product_description + p').text().trim() as string === undefined || ''
      ? null :
      $(element).find('#product_description + p').text() as string
    const source_page = !source_page_url ? null : source_page_url
    const fetched_at = new Date().toISOString()
    result =  {
      title : title,
      product_relativeUrl : product_relativeUrl,
      priceTxt : priceTxt,
      inStockAvailable : inStockAvailable,
      star_rating : star_rating,
      product_description : product_description,
      source_page : source_page,
      fetched_at : fetched_at,
    }
  });
  return result
}


try {
  let url = "https://books.toscrape.com/catalogue/category/books_1/page-1.html";
  let accumulator = { setLinks: new Set<[{ baseUrl: string }, { bookPageUrl: string }]>(), totalLinkfound: 0 };
  let no_of_books = 1

  for (let i = 1; i <= 3; i++) {
    await downloadPage(url, i, "catalogue-page")
    const { nextPage, setLinks, totalLinkfound } = await parseProductAddress(url, i)
    url = new URL(nextPage, url).href
    accumulator.setLinks = new Set([...accumulator.setLinks, ...setLinks])
    accumulator.totalLinkfound += totalLinkfound
  }

  for (const link of accumulator.setLinks) {
    await downloadPage(link[1].bookPageUrl, no_of_books, "book-page");
    const result = parseBookPageRecord(link[1].bookPageUrl, no_of_books, link[0].baseUrl);
    console.log(result);
    no_of_books++
  }

  console.log({
    cataloguePages: 3,
    discoveredLinks: accumulator.totalLinkfound,
    uniqueLinks: accumulator.setLinks.size,
  })
} catch (e) {
  console.error(e);
}
