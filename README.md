# WebScraper for books.toscrape.com
This webscraper is designed to scrape book data from [books.toscrape.com](https://books.toscrape.com).
## Target Classification
* Site : [books.toscrape.com](https://books.toscrape.com)
* Why: The chosen website is a sandbox and intended for web scrapping.
* Data Collected: title, product_url, price_text, price_gbp, availability_text, rating_text, description
* Limitations: Limited only to the first 3 catalogue pages (Travel, Mystery, Historical Fiction)
* robot.txt: /robots.txt path returned undefined, meaning that the site has no restriction on what data to scrape.

<br>
I will not reuse this code on another site without checking its rules and terms first

## How to
* Clone the repository using `git clone https://github.com/ItsDefinitelyNichi17/web-scraper.git`
* Install the required dependencies using `npm install`
* Run the scraper using `npm run start`

## Record Schema
```
BookSchema = z.object({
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
```
## Politeness of Scraping
* Each request from the page has a delay of .5 seconds
* Defined user-agent with a custom name and git repository
* Added cache so that the scraper wont fetch again if the data were aleady fetched before
* The fetch result will throw an error if it waits 5 seconds

## Limitations and Review
### Limitations 
* It can only fetch the "book to scrape" website and the said records
* It can fetch multiple pages within the website, but in default, it is 4 pages
* The download function part is sloppy and not optimized for better performance
### Review
* The code is very bloated, as I compile all the functions and codes in one single file [index.ts](src/index.ts)
* The code is difficult to read caused by the first reason.
* **Overall review and points for improvements**: the scraper still needs some improvements, especially if something goes wrong. It only records error for the scraped BookSchema object and not when something goes wrong with fetching the pages or URLs. The code's readbility is also one of the problem.

## Output
Check the output in the [output](output/) directory. check the [run-report.json](output/run-report.json) file for the run report. No headless browser was needed because the server sends fully pre-rendered static HTML in its initial response, making client-side JavaScript execution redundant and costly
