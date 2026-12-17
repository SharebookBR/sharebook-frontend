import { MyDownloadedEbook } from './MyDownloadedEbook';

export interface MyEbookDownloadsSummary {
  booksDownloaded: number;
  items: MyDownloadedEbook[];
}
