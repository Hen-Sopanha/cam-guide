# Cam Guide

A phone camera website that shows you where things should go. Pick food, people or scenery, match the outline, set the light and colour, shoot, then edit and export. Photos stay on the phone; nothing is uploaded.

Plain HTML, CSS and JavaScript. There is nothing to build.

## Put it online

1. Create an empty GitHub repository called `cam-guide`. On a free GitHub account it must be public for Pages to work.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**. Do this before the first push, or the deploy step fails. If that happens, set it and re-run the workflow.
3. In this folder, run:

   ```
   git init -b main
   git add .
   git commit -m "First version"
   git remote add origin https://github.com/YOUR-NAME/cam-guide.git
   git push -u origin main
   ```

4. When the **Test and deploy** run is green, open `https://YOUR-NAME.github.io/cam-guide/` on your phone.

Every push to `main` runs the tests and deploys again.

## Try it on your computer

Run `npm start`, open the address it prints, and choose **Open it here anyway**. The webcam works on `localhost`. A phone on your Wi-Fi cannot use the camera through your computer's IP address, because browsers need HTTPS for that.

Run the tests with `npm test` (Node 22 or newer).

## Where things are

| File | What it does |
| --- | --- |
| `app/js/guides.js` | Every guide: outline, tips, target angle. Add new ones here |
| `app/js/looks.js` | Film looks and the shader that draws them |
| `app/js/level.js` | Turns phone angle and light into instructions |
| `app/js/camera.js` | Opens the camera, and its error messages |
| `app/js/editor.js`, `geometry.js` | Editing, cropping and export |
| `app/js/store.js` | Keeps photos in the browser (IndexedDB) |
| `app/js/main.js` | Connects it all to the screen |
| `app/sw.js` | Offline support. Add new files to its list |
| `.github/workflows/deploy.yml` | Tests, then deploys `app/` to GitHub Pages |

## Good to know

- Everything you adjust before the shot is saved as an edit, so you can still change it afterwards. The exception is brightness on phones that let the browser set the real camera exposure (mostly Chrome on Android).
- A website cannot put photos in the gallery by itself. On iPhone, **Save to Photos** opens the share sheet, where you tap **Save Image**. On Android the photo goes to the Download folder.
- The guidance uses outlines, phone angle and brightness. It does not recognise what is in the photo.
- Photos are captured from the live video, so they have fewer pixels than your phone's own camera app.
- Shoot with the phone upright. Wide guides are cropped for you.
- Browsers can clear stored photos, so save the ones you want to keep.

Font: Saira Semi Condensed, SIL Open Font License (`app/fonts/OFL.txt`).
