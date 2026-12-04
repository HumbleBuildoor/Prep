# The loadout figure and its icons

Two things on the Operator's page come from other projects. Neither is kept in this repository as source files: the tools here
turn them into the small files the app uses.

## The body

`js/body.js` and `img/body-*.webp` are made by `build.py` from the MakeHuman base model:

- the base mesh, the male and female body shapes ("macro targets"), the rig and the skin weights of
  [MPFB2](https://github.com/makehumancommunity/mpfb2), the MakeHuman plugin for Blender;
- licence of those assets: CC0 1.0, public domain (`LICENSE.ASSETS.md` in that repository). No credit is required. The app gives
  one anyway, under More, "Where the figures come from".

What the tool does: shapes the mesh male, female and halfway between; turns the arms down from the model's rest pose with its own
rig; draws it front-on with a small software renderer; and works out, from the skin weights and joints, the outline of each zone
a piece of the loadout sits on. The body wears the model's own "tights" helper, a plain body suit. Nothing is drawn by hand.

```sh
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 /tmp/mpfb2      # made from commit d9648f3
pip install numpy opencv-python-headless pillow
python3 tools/figure/build.py --mpfb /tmp/mpfb2
```

## The icons

`js/glyphs.js` is made by `glyphs.py` from [game-icons.net](https://game-icons.net):

- the icons are by Delapouite, Lorc, Rihlsul and Sbed, taken as they are from https://github.com/game-icons/icons;
- licence: Creative Commons Attribution 3.0 (`license.txt` in that repository). It asks for a mention of who made them. The app
  gives it under More, "Where the figures come from", and `js/glyphs.js` lists who drew which.

```sh
git clone --depth 1 https://github.com/game-icons/icons /tmp/game-icons         # made from commit 82d9488
python3 tools/figure/glyphs.py --icons /tmp/game-icons
```

After either tool, run `python3 tools/stamp.py` and the tests.
