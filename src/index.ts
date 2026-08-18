import fs from 'fs';
import path from 'path';

const url = "https://books.toscrape.com/catalogue/category/books/travel_2/index.html";


async function downloadPage(url: string, pageNumber: number) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "webscraper/1.0(https://github.com/ItsDefinitelyNichi17/web-scraper)"
    },
    signal: AbortSignal.timeout(5000)
  })
  try {
    if(!response.ok) {
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }
    const text = await response.text();
    fs.writeFileSync(path.join(import.meta.dirname, `../cache/catalogue-page-${pageNumber}.html`), text);
    console.log(`Downloaded: ${url} to catalogue-page-${pageNumber}.html`);
    return;
  } catch (e) {
    throw e;
  }
}

downloadPage(url);
