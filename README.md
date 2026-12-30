# Summalator

Add a file you can't read and get its main points, first in its own language, then in English. Made with Chinese files in mind, but it works for other languages too.

![Screenshot](img/screenshot.png)

## What it does

- **Files:** a short overview, the main points, key dates and amounts, and important terms with pinyin. Pick *Full explanation* for a walk through the whole file in plain words.
- **Images:** the text found in the image is boxed and numbered. Each number is explained under the image with its reading, translation and a short note.
- **Images inside files:** pictures in Word, PowerPoint and Excel files and scanned PDF pages are read the same way.
- Copy the result or download it as Markdown.

Supported: docx, pptx, xlsx, pdf, html, epub, txt, md, csv, tsv, json, srt, vtt, png, jpg, webp, gif, bmp.
Old doc, ppt and xls files need to be saved in the newer format first.

## Setup

You need an API key for the service that reads the files.

1. Get a free key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Open the app, go to **Settings** and paste it in.

Any OpenAI-compatible service works as well, including a local [Ollama](https://ollama.com) server. Choose *Other* and enter its address and a model that can read images. For a local server, allow the page's address in `OLLAMA_ORIGINS`.

## Run it

There is nothing to build.

```
git clone https://github.com/ChlydEydi/Summalator.git
cd Summalator
npm start
```

Then open http://localhost:8000. `npm start` uses Python 3; any static file server will do.

To put it online, go to **Settings > Pages** in the repository and deploy from the `main` branch.

## Privacy

Files are opened in the browser. Only their text and images are sent, straight to the service chosen in Settings. The key is kept until the tab is closed, or in this browser if *Remember on this computer* is ticked. Google may use what is sent on its free plan to improve its products, so don't use it for confidential files.

## Tests

```
npm test
```
