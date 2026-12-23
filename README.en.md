# TODAYOUTFIT

[Español](README.md)

A free, open source app that knows which clothes you own and which are in the laundry, and every evening suggests what to wear tomorrow based on the weather.

![Suggestion for tomorrow and wardrobe, in light and dark mode](docs/captura.png)

It runs in the browser on your phone and computer, and you can install it as an app. No account, no keys and no paid AI needed.

## What it does

- **Your wardrobe:** add clothes by choosing type and color, or take one photo of several items and the app removes the background, separates them and detects the color. A store's product photo works too.
- **Laundry:** mark what you put in the wash and it is not suggested until it is ready again (1 or 2 days). If you forget, you can log it the next day.
- **Rule-based suggestions, no AI:** temperature, rain, colors, formality and not repeating what you wore recently. It learns from your 👍 and 👎.
- **Evening reminder:** a notification with tomorrow's outfit, at the time you choose.
- **Diary:** what you wore each day, with a photo if you like.
- **Backup:** export and import everything in one file.
- **In English and Spanish.**

## Privacy

Your clothes, photos and history are stored only on your device. This is all that leaves it:

| What | Where to | When |
|---|---|---|
| The coordinates of your city and the cities you search for | [Open-Meteo](https://open-meteo.com/) | When checking the weather |
| The address to send you the reminder, the time and the time zone | The app's server (Cloudflare) and your browser's notification service | Only if you turn on the reminder |
| Nothing of yours: the AI models are just downloaded | IMG.LY's CDN; also Hugging Face and jsDelivr if you turn on type detection | The first time you use photos |

Since the data is only on your device, clearing your browser data deletes it. Make a backup now and then.

## Status

In development. Tested in Chrome on Windows; it still needs thorough testing on Android and iPhone.

- On iPhone, notifications only work with the app added to the Home Screen (iOS 16.4 or later).
- A light item photographed on a light background comes out with holes.

What comes next is in [PLAN.md](PLAN.md) (in Spanish).

## Try it on your computer

You need [Node.js](https://nodejs.org/) 22.19 or later.

```
npm install
npm run dev
```

Everything works this way except the evening reminder. To try the reminder too, or to publish your own copy for free on Cloudflare, follow the steps in [PLAN.md](PLAN.md#probar-en-local) (in Spanish).

## Built with

[Vue](https://vuejs.org/), [Vite](https://vite.dev/), [Dexie](https://dexie.org/), [@imgly/background-removal](https://github.com/imgly/background-removal-js), [Transformers.js](https://github.com/huggingface/transformers.js) and Cloudflare Workers. Weather data by [Open-Meteo](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its free API is for non-commercial use only.

## License

[AGPL-3.0](LICENSE). You can use, change and share it. If you publish a modified version, including as a website, you must offer its source code under the same license.
