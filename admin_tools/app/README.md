# The dashboard as an app (Windows)

Needs Node.js, Git and Vivaldi.

## Set up, once

1. Save your work in the dashboard you use now and close it: edits not saved there don't follow into the app.
2. In the site folder GitHub Desktop uses, open `admin_tools\app` and double-click **Create desktop shortcut.cmd**. If Windows warns about the file, choose *More info › Run anyway*.
3. Open **Athenaeum Dashboard** from the desktop. A small minimised window is the app itself; it closes about 15 seconds after the dashboard.

Made the shortcut, then moved the folder? Make it again.

## Publish

**Save** writes to your folder. **Publish** makes it public:

- *Content* (what you edit in the dashboard) is ticked, with the pictures it shows. *Other files* (pages, scripts, unzipped deliveries) are not: tick them if they should go too.
- Only ticked files go out. Commits you already made in GitHub Desktop and did not push go out as well; the window names them.
- The first time, Git may open a window to sign in to GitHub. The app never sees or stores the password.

If something is in the way, it stops and says what. Nothing is overwritten, here or on GitHub. GitHub Desktop keeps working on the same folder.

## If it doesn't open

- *Vivaldi was not found*: run, in the site folder, `node admin_tools\app\athenaeum.js --shortcut --browser "C:\path\to\vivaldi.exe"`.
- *Another program uses port 4747*: the same with `--port 4750`.
- Its window has its own profile (`%LOCALAPPDATA%\Athenaeum Dashboard`), apart from your everyday Vivaldi.
