import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';


const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const setLinks = new Set<string>();
let totalLinkfound = 0
async function downloadPage(url: string, pageNumber: number) {
  if(fs.existsSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`))) {
    console.log(`catalogue-page-${pageNumber}.html already in cache`);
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
    fs.writeFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`), text);
    console.log(`catalogue-page-${pageNumber}.html downloaded`);
    sleep(500) // delay the fetch for half a second so the server wont overload
    return;
  } catch (e) {
    throw e;
  }
}

async function parseLink(url: string, pageNumber: number) {
  const html = fs.readFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`)).toString();
  const $ = cheerio.load(html);
  $('h3 a').each((_, element) => {
    const text = $(element).attr('href') as string;
    const absUrl = new URL(text, url).href;
    setLinks.add(absUrl)
    totalLinkfound++
  });

  const nextPage = $('.next a').attr('href') as string;
  return nextPage
}

(async () => {
  try {
    let url = "https://books.toscrape.com/catalogue/category/books_1/page-1.html";
    for (let i = 1; i <= 3; i++) {
      await downloadPage(url, i)
      const nextPage = await parseLink(url, i)
      url = new URL(nextPage, url).href
    }
    console.log({
      cataloguePages: 3,
      discoveredLinks: totalLinkfound,
      uniqueLinks: setLinks.size,
    })
  } catch (e) {
    console.error(e);
  }
})();
