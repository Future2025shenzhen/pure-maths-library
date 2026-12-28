// Crop coordinates always belong to the original. Only full-document actions
// use the print edition and its pagination. Never guess a removed page.
export function edition(paper, page) {
  const original = paper.downloadQp || paper.qp || paper.pdf;
  const mapped = page == null ? 1 : paper.twoUp ? Math.ceil(page / 2) : paper.printPages?.[page];
  const print = !!paper.printPdf;
  const url = print ? paper.printPdf : original;
  const start = print ? (Number.isInteger(mapped) && mapped>0 ? mapped : 1) : page || 1;
  return {url, start, print, original, href:page == null ? url : url+'#page='+start};
}

export function readerEdition(papers, url, page, key='pdf') {
  const source = papers.find(p => p[key] === url && p.printPdf);
  if (!source) return {url, start:page || 1, print:false};
  return edition(source, page);
}
