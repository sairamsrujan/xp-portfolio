# Portfolio: XP desktop

My portfolio as an interactive XP-style desktop, with a Start menu, taskbar and working programs. Plain HTML, CSS and JavaScript.

**Live:** https://sairamsrujan.github.io/xp-portfolio/

## Change the content

Open **https://sairamsrujan.github.io/xp-portfolio/admin/**. You can edit your profile, projects, experience, education, skills, music and wallpaper, upload a photo and resume, preview the result, and press **Publish**.

The first time you publish, the editor asks for a GitHub token and explains how to make one. The token stays in your browser. One publish can update both the Mac and the XP site.

You can also edit `content.json` directly. It holds everything the site shows.

## Run it locally

There is nothing to install and no build step:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

| Path | What it is |
| --- | --- |
| `content.json` | All text, links and settings |
| `assets/` | Uploaded photo, resume and music |
| `js/`, `css/` | This desktop's look and layout |
| `core/` | Window manager, Terminal, Minesweeper, Paint, Music |
| `admin/` | The content editor |

The `core/` and `admin/` folders are the same in both portfolio repositories, so copy changes across.
