import * as pdfjsLib from './libs/pdfjs/build/pdf.mjs';

const workerSrc =
  typeof chrome !== 'undefined' && chrome.runtime?.getURL
    ? chrome.runtime.getURL('libs/pdfjs/build/pdf.worker.mjs')
    : new URL('./libs/pdfjs/build/pdf.worker.mjs', import.meta.url).href;

if (pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
}

const target = typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : null;
if (target) {
  target.pdfjsLib = pdfjsLib;
}
