# Cam Guide

A phone camera website that shows you where things should go. Pick food, people or scenery, match the outline, set the light and colour, shoot, then edit and export. Photos stay on the phone unless you set up the shared login below.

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

## Shared login (optional)

One account, used on both phones, with one private photo library. It runs on [Supabase](https://supabase.com), which has a free plan.

1. Sign up at Supabase and create a project. Choose a region near you, such as Singapore.
2. Open **SQL Editor**, paste all of `supabase/setup.sql`, and press **Run**.
3. Under **Authentication > Users**, choose **Add user > Create new user**. Enter the email and a long password you will both use, and keep **Auto Confirm User** ticked.
4. Under **Authentication > Sign In / Providers**, turn off **Allow new users to sign up**.
5. Copy the project URL and the **publishable** key into `app/js/config.js`, then push. Both are safe to publish. The **secret** key is not: never put it in this project.
6. On each phone, open your photo library in the app and tap **Sign in**.

To change the password or remove the login, use the same **Users** page.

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
| `app/js/painter.js` | Draws a finished photo from the original and its edit |
| `app/js/viewer.js` | Swiping through photos full screen |
| `app/js/store.js` | Keeps photos in the browser (IndexedDB) |
| `app/js/album.js`, `cloud.js` | Sign-in, and syncing photos with the account |
| `app/js/config.js` | Your Supabase address and public key |
| `supabase/setup.sql` | Creates the private photo storage and its rules |
| `app/js/main.js` | Connects it all to the screen |
| `app/sw.js` | Offline support. Add new files to its list |
| `.github/workflows/deploy.yml` | Tests, then deploys `app/` to GitHub Pages |

## Good to know

- Everything you adjust before the shot is saved as an edit, so you can still change it afterwards. The exception is brightness on phones that let the browser set the real camera exposure (mostly Chrome on Android).
- A website cannot put photos in the gallery by itself. On iPhone, **Save to Photos** opens the share sheet, where you tap **Save Image**. On Android the photo goes to the Download folder.
- The guidance uses outlines, phone angle and brightness. It does not recognise what is in the photo.
- Photos are captured from the live video, so they have fewer pixels than your phone's own camera app.
- Camera settings (adjustments, film, guide, timer, zoom, front or back camera) are remembered on each phone separately.
- Shoot with the phone upright. Wide guides are cropped for you.
- Without the login, browsers can clear stored photos, so save the ones you want to keep.
- With the login, photos wait on the phone when there is no internet and upload later. The camera works offline; opening an older photo does not.
- While the photo library is open, it checks for new photos every 10 seconds.
- Supabase pauses free projects after a week without use. Restore it from the Supabase dashboard.

Font: Saira Semi Condensed, SIL Open Font License (`app/fonts/OFL.txt`).
