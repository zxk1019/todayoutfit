# TODAYOUTFIT

[Español](README.md)

A free, open source app that knows which clothes you own and which are in the laundry, and every evening suggests what to wear tomorrow based on the weather.

![Suggestion for tomorrow, 3D model and wardrobe](docs/captura.png)

It runs in the browser on your phone and computer, and you can install it as an app. No account, no keys and no paid AI needed.

**Use it here: https://todayoutfit.iamzxk1019.workers.dev**

## What it does

- **Your wardrobe:** fill it by tapping colors (each tap is one item), or take one photo of several items and the app removes the background, separates them and detects the color. On plain clothes, or ones with a logo, it also removes shadows and most wrinkles, and you can always go back to the original photo. A store's product photo works too.
- **Laundry:** mark what you put in the wash and it is not suggested until it is ready again (1 or 2 days). If you forget, you can log it the next day.
- **Rule-based suggestions, no AI:** temperature, rain, colors, formality and not repeating what you wore recently. It learns from what you do not like.
- **Something you really want to wear:** tap an item to keep it and the app finds the rest of the outfit.
- **Evening reminder:** a notification with tomorrow's outfit, at the time you choose.
- **Diary:** what you wore each day, with a photo if you like.
- **Packing:** for a trip, it tells you what to take and what to wear each day based on the weather there.
- **Before you buy:** see how many ways an item goes with what you already own.
- **What you are missing:** compares your clothes with a year of weather in your city and tells you which item would give you the most outfits. Sometimes, none.
- **Statistics:** what you wear most, what you never wear and the cost per wear.
- **Phone and computer in sync (optional):** through your own Dropbox.
- **Backup:** export and import everything in one file.
- **Your own AI (optional extra):** with your own key or Ollama, ask for things like "something for a date". The app works just as well without it.
- **3D model:** a mannequin with roughly your height, weight and any measurements you want to add, wearing the outfit. You also choose the skin, hair, eyes and mouth. Items with a photo show their print, sleeves included, and a second photo adds the real back. You choose whether each item is short or long, tight or loose. Shoes only get their color.
- **Virtual try-on (optional extra):** puts the clothes on a photo of you, using a [program](probador/README.md) (instructions in Spanish) for computers with an NVIDIA graphics card.
- **In English, Spanish, French and Chinese.**

## Privacy

Your clothes, photos and history are stored on your device, not on a server of ours. This is all that leaves it:

| What | Where to | When |
|---|---|---|
| The coordinates of your city and your trip destinations, and the cities you search for | [Open-Meteo](https://open-meteo.com/) | When checking the weather or working out what you are missing |
| The address to send you the reminder, the time and the time zone | The app's server (Cloudflare) and your browser's notification service | Only if you turn on the reminder |
| Your clothes, photos, history and the model's measurements | A folder in your Dropbox, the only one the app can see | Only if you connect Dropbox |
| The list of your available clothes, what you wore this week, the weather and what you type (no photos, no city) | The AI service you choose | Only if you set up your own AI and ask it |
| Your photo and photos of the clothes you try on | The try-on program, on your own computer | Only if you use the virtual try-on |
| Nothing of yours: the AI models are just downloaded | IMG.LY's CDN; also Hugging Face and jsDelivr if you turn on type detection | The first time you use photos |

If you do not connect Dropbox, the data is only on your device: clearing your browser data deletes it. Make a backup now and then.

## Status

In development. Tested on Windows (Chrome) and on an Android phone (Brave); it still needs testing on an iPhone.

- Sync has been tested with a real Dropbox between a computer and an Android phone; it still needs testing on an iPhone.
- Using your own AI has been tested with DeepSeek, but not with Ollama or the other services.
- The virtual try-on has been tested with sample photos on a Windows computer with an RTX 5050.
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

[Vue](https://vuejs.org/), [Vite](https://vite.dev/), [Dexie](https://dexie.org/), [three.js](https://threejs.org/), [@imgly/background-removal](https://github.com/imgly/background-removal-js), [Transformers.js](https://github.com/huggingface/transformers.js) and Cloudflare Workers. The try-on uses [FASHN VTON](https://github.com/fashn-AI/fashn-vton-1.5). Weather data by [Open-Meteo](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its free API is for non-commercial use only. [Archivo](https://github.com/Omnibus-Type/Archivo) typeface, licensed under [OFL 1.1](src/fuentes/LICENCIA-ARCHIVO.txt).

## License

[AGPL-3.0](LICENSE). You can use, change and share it. If you publish a modified version, including as a website, you must offer its source code under the same license.
