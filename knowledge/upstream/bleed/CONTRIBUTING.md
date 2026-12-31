# Contributing

Thanks for taking an interest in Bleed. Bug reports and ideas are the best way to help.

## Pull requests are turned off

This repository doesn't take external pull requests. You're welcome to read the code, run it, fork it, and change it under the [MIT license](LICENSE). If you've found a fix, describe it in an issue.

## Report a bug or share an idea

**In the app.** Open [bleed.build/app](https://bleed.build/app) and choose **Feedback**. You'll find it:

- at the bottom of the left rail
- on the Home bar
- in the **?** help menu
- under <kbd>⌘</kbd> <kbd>K</kbd>, as "Send feedback…"

You don't need an account. Leave a way to reach you if you'd like a reply.

**On GitHub.** [Open an issue](https://github.com/anomalyco/bleed/issues/new/choose). This is better for anything with steps, screenshots, or a file attached. Issues are public, so don't attach work you want to keep private, or paste a room link or an agent code.

A good bug report says what you did, what you expected, and what happened, along with your browser and operating system. A small `.bleed` file that shows the problem helps a lot.

## Run it yourself

The quickest way is Docker:

```sh
git clone https://github.com/anomalyco/bleed.git
cd bleed
docker build -t bleed .
docker run --rm -p 127.0.0.1:48995:48995 bleed
```

Then open <http://localhost:48995/app>.

To build on a Mac, or host your own copy, see [Run your own](README.md#run-your-own) and [Build from source](README.md#build-from-source).
