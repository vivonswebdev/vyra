// Atelier vêtement : la broderie du projet, à taille réelle, sur un vêtement simulé ; patron 2D relié ; textes
// imprimés d'aperçu ; mise en scène gardée dans le navigateur.
import { expect, test, type Page } from "@playwright/test";
import { signupApi, trackErrors, waitSaved } from "./helpers";

/** Somme d'échantillons de pixels d'un canevas (0 si vide), pour vérifier qu'il dessine et qu'il change. */
const sample = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((c: HTMLCanvasElement) => {
    const probe = document.createElement("canvas");
    probe.width = 160; probe.height = 120;
    const ctx = probe.getContext("2d")!;
    ctx.drawImage(c, 0, 0, probe.width, probe.height);
    const d = ctx.getImageData(0, 0, probe.width, probe.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3];
    return sum;
  });

test("atelier : broderie du projet sur un vêtement 3D et un patron 2D, textes imprimés, mise en scène gardée", async ({ page }) => {
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];

  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  const layers = page.getByTestId("at-layers").getByRole("listitem");
  await expect(layers).toHaveCount(2);
  await expect(page.getByTestId("at-layers")).toContainText("Broderie du projet");

  // La broderie est montrée à sa taille réelle et ne se redimensionne pas ici.
  await page.getByTestId("at-layers").getByRole("button", { name: /Broderie du projet/ }).click();
  await expect(page.getByTestId("at-props")).toContainText(/Taille réelle : \d+,\d × \d+,\d cm/);

  // Les deux vues dessinent réellement.
  await expect.poll(() => sample(page, "at-3d")).toBeGreaterThan(0);
  await expect.poll(() => sample(page, "at-2d")).toBeGreaterThan(0);

  // Changer de vêtement change le patron.
  const before = await sample(page, "at-2d");
  await page.getByRole("group", { name: "Vêtement" }).getByRole("button", { name: "Hoodie" }).click();
  await expect.poll(() => sample(page, "at-2d")).not.toBe(before);

  // Texte imprimé d'aperçu : ajouté, modifié, il apparaît dans le patron.
  await page.getByTestId("at-add-text").click();
  await expect(layers).toHaveCount(3);
  const withText = await sample(page, "at-2d");
  await page.getByTestId("at-text").fill("ATELIER VYRA");
  await expect(page.getByTestId("at-layers")).toContainText("ATELIER VYRA");
  await expect.poll(() => sample(page, "at-2d")).not.toBe(withText);

  // Maquette par défaut ; la simulation reste disponible (rendu tissu et redrapé : aucune erreur).
  await expect(page.getByRole("group", { name: "Modèle 3D" }).getByRole("button", { name: "Maquette" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "Modèle 3D" }).getByRole("button", { name: "Simulation" }).click();
  await page.getByRole("button", { name: "Marine" }).click();
  await page.getByTestId("at-redrape").click();

  // Mise en scène gardée dans ce navigateur, par projet.
  await page.reload();
  await expect(page.getByTestId("at-layers").getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("group", { name: "Vêtement" }).getByRole("button", { name: "Hoodie" })).toHaveAttribute("aria-pressed", "true");

  // L'éditeur propose l'atelier.
  await page.goto(`/studio/p/${id}`);
  await page.getByTestId("tab-export").click();
  await expect(page.getByTestId("open-atelier")).toHaveAttribute("href", `/studio/p/${id}/atelier`);
  expect(errors).toEqual([]);
});

test("atelier : image importée et motif continu sur tout le vêtement (devant, manches, dos)", async ({ page }) => {
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];
  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  const layers = page.getByTestId("at-layers").getByRole("listitem");
  await expect(layers).toHaveCount(2);
  await expect.poll(() => sample(page, "at-2d")).toBeGreaterThan(0);

  // Image : importée, posée sur le devant, puis étendue à tout le vêtement.
  const before = await sample(page, "at-2d");
  await page.getByTestId("at-image-file").setInputFiles("packages/engine/fixtures/motifs/02-fleur.png");
  await expect(layers).toHaveCount(3);
  await expect(page.getByTestId("at-layers")).toContainText("02-fleur.png");
  await expect.poll(() => sample(page, "at-2d")).not.toBe(before);
  await page.getByRole("group", { name: "Pièce" }).getByRole("button", { name: "Tout le vêtement" }).click();
  await expect(page.getByTestId("at-props")).toContainText("Motif continu");
  const onSheet = await sample(page, "at-2d");
  await page.locator("#at-img-w").fill("120");
  await expect.poll(() => sample(page, "at-2d")).not.toBe(onSheet);

  // Forme : une bande sur toute la feuille, donc tout le tour du vêtement.
  const withImage = await sample(page, "at-2d");
  await page.getByTestId("at-add-shape").click();
  await expect(layers).toHaveCount(4);
  await expect(page.getByTestId("at-layers")).toContainText("Tout le vêtement");
  await expect.poll(() => sample(page, "at-2d")).not.toBe(withImage);
  await expect.poll(() => sample(page, "at-3d")).toBeGreaterThan(0);

  // Gardés dans ce navigateur, image comprise.
  await page.reload();
  await expect(page.getByTestId("at-layers").getByRole("listitem")).toHaveCount(4);
  await expect(page.getByTestId("at-layers")).toContainText("02-fleur.png");
  expect(errors).toEqual([]);
});

test("atelier : espace de travail (unités du patron, scène photo, annuler, photo 3D)", async ({ page }) => {
  // Scénario le plus long (trois rechargements, maquettes recalculées) : délai élargi, surtout sur mobile.
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];
  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  const layers = page.getByTestId("at-layers").getByRole("listitem");
  await expect(layers).toHaveCount(2);

  // Règles du patron : changer d'unité redessine le patron.
  await expect.poll(() => sample(page, "at-2d")).toBeGreaterThan(0);
  const inCm = await sample(page, "at-2d");
  await page.getByRole("group", { name: "Unité" }).getByRole("button", { name: "in" }).click();
  await expect.poll(() => sample(page, "at-2d")).not.toBe(inCm);

  // Annuler / rétablir un ajout de calque.
  await page.getByTestId("at-add-text").click();
  await expect(layers).toHaveCount(3);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(layers).toHaveCount(2);
  await page.getByRole("button", { name: "Rétablir" }).click();
  await expect(layers).toHaveCount(3);

  // Scène : fond, ombre de feuillage, lumière, cintre ; gardés dans le navigateur.
  await page.getByRole("tab", { name: "Scène" }).click();
  await page.getByRole("button", { name: "Sauge" }).click();
  // Présentation portée par défaut (sans cintre) ; sur cintre, le cintre peut être masqué.
  await expect(page.getByRole("group", { name: "Présentation" }).getByRole("button", { name: "Porté" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "Présentation" }).getByRole("button", { name: "Sur cintre" }).click();
  await page.getByRole("switch", { name: "Cintre" }).uncheck();
  await page.getByRole("button", { name: "Assorti au vêtement" }).click();
  await expect(page.getByRole("button", { name: "Assorti au vêtement" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Sauge" }).click();
  await page.getByRole("group", { name: "Lumière" }).getByRole("button", { name: "Douce" }).click();
  await page.getByRole("group", { name: "Ombre portée" }).getByRole("button", { name: "Fenêtre" }).click();
  await expect.poll(() => sample(page, "at-3d")).toBeGreaterThan(0);
  await page.reload();
  await page.getByRole("tab", { name: "Scène" }).click();
  await expect(page.getByRole("button", { name: "Sauge" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Présentation" }).getByRole("button", { name: "Sur cintre" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch", { name: "Cintre" })).not.toBeChecked();
  await expect(page.getByRole("group", { name: "Ombre portée" }).getByRole("button", { name: "Fenêtre" })).toHaveAttribute("aria-pressed", "true");

  // Coupe oversize et finition délavée : le patron et le vêtement changent, et le choix est gardé.
  await page.getByRole("tab", { name: "Création" }).click();
  const plain = await sample(page, "at-2d");
  await page.getByRole("group", { name: "Vêtement" }).getByRole("button", { name: "Oversize" }).click();
  await page.getByRole("group", { name: "Finition" }).getByRole("button", { name: "Délavé acide" }).click();
  await expect.poll(() => sample(page, "at-2d")).not.toBe(plain);
  await page.reload();
  await expect(page.getByRole("group", { name: "Vêtement" }).getByRole("button", { name: "Oversize" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Finition" }).getByRole("button", { name: "Délavé acide" })).toHaveAttribute("aria-pressed", "true");

  // Photo 3D : un PNG est téléchargé.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("at-snapshot").click()]);
  expect(download.suggestedFilename()).toMatch(/-teeOver-3d\.png$/);
  expect(errors).toEqual([]);
});

test("atelier : import d'un modèle 3D externe (.obj), gardé dans le navigateur, puis retiré", async ({ page }) => {
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];
  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  await expect.poll(() => sample(page, "at-3d")).toBeGreaterThan(0);

  // Un fichier qui n'est pas un modèle est refusé, sans rien changer.
  await page.getByTestId("at-model-file").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("pas un modèle") });
  await expect(page.getByText("Fichier refusé : il faut un .glb ou un .obj.")).toBeVisible();
  await expect(page.getByTestId("at-model-info")).toHaveCount(0);

  // Un vêtement très simple en .obj (mètres) : un corps et deux manches.
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, base: number) =>
    `v ${x0} ${y0} ${z}\nv ${x1} ${y0} ${z}\nv ${x1} ${y1} ${z}\nv ${x0} ${y1} ${z}\nf ${base} ${base + 1} ${base + 2}\nf ${base} ${base + 2} ${base + 3}\n`;
  const obj = quad(-0.25, 0.25, 0, 0.7, 0.1, 1) + quad(-0.25, 0.25, 0, 0.7, -0.1, 5) + quad(0.25, 0.5, 0.5, 0.7, 0.05, 9) + quad(-0.5, -0.25, 0.5, 0.7, 0.05, 13);
  const before = await sample(page, "at-3d");
  await page.getByTestId("at-model-file").setInputFiles({ name: "vetement.obj", mimeType: "model/obj", buffer: Buffer.from(obj) });
  await expect(page.getByTestId("at-model-info")).toContainText("vetement.obj · 8 triangles");
  await expect(page.getByRole("group", { name: "Modèle 3D" }).getByRole("button", { name: "Importé" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => sample(page, "at-3d")).not.toBe(before);

  // Gardé dans ce navigateur : toujours là après rechargement.
  await page.reload();
  await expect(page.getByTestId("at-model-info")).toContainText("vetement.obj");
  await expect(page.getByRole("group", { name: "Modèle 3D" }).getByRole("button", { name: "Importé" })).toHaveAttribute("aria-pressed", "true");

  // Retiré : retour à la maquette, et il ne revient pas.
  await page.getByTestId("at-model-remove").click();
  await expect(page.getByTestId("at-model-info")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Modèle 3D" }).getByRole("button", { name: "Maquette" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByTestId("atelier")).toBeVisible();
  await expect(page.getByTestId("at-model-info")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("atelier : pack de production (impressions 300 DPI, fiche PDF, broderie PES et DST)", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];
  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  await expect(page.getByTestId("at-layers").getByRole("listitem")).toHaveCount(2);
  await page.getByTestId("at-image-file").setInputFiles("packages/engine/fixtures/motifs/02-fleur.png");
  await expect(page.getByTestId("at-layers").getByRole("listitem")).toHaveCount(3);
  await expect.poll(() => sample(page, "at-2d")).toBeGreaterThan(0);
  // La netteté de l'image à sa taille d'impression est affichée ; agrandie, elle passe sous le seuil conseillé.
  await expect(page.getByTestId("at-img-dpi")).toContainText(/Netteté à cette taille : \d+ DPI\./);
  await page.locator("#at-img-w").fill("160");
  await expect(page.getByTestId("at-img-dpi")).toContainText("l'impression sera floue");
  await page.locator("#at-img-w").fill("10");
  await expect(page.getByTestId("at-img-dpi")).not.toContainText("floue");

  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 150_000 }), page.getByTestId("at-export").click()]);
  expect(download.suggestedFilename()).toMatch(/_pack-production\.zip$/);
  const buf = await (await import("node:fs/promises")).readFile(await download.path());

  // Lecture de l'archive par son répertoire central.
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), end = buf.length - 22, files = new Map<string, Buffer>();
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  for (let i = 0, p = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
    const size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    files.set(buf.subarray(p + 46, p + 46 + n).toString("utf8"), buf.subarray(start, start + size));
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const names = [...files.keys()];
  expect(names).toContain("fiche-technique.pdf");
  expect(names).toContain("LISEZ-MOI.txt");
  expect(names).toContain("apercus/patron.jpg");
  expect(names.filter((n) => n.startsWith("broderie/")).map((n) => n.split(".").pop()).sort()).toEqual(["dst", "pes"]);
  expect(files.get("fiche-technique.pdf")!.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");

  // Devant (image) et dos (texte) : pièces entières à 300 DPI, soit 54 × 72 cm → 6 378 × 8 504 px.
  for (const name of ["impressions/devant_54x72cm_300dpi.png", "impressions/dos_54x72cm_300dpi.png"]) {
    const png = files.get(name)!;
    expect(png, name).toBeTruthy();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([6378, 8504]);
    expect(png.subarray(37, 41).toString("latin1")).toBe("pHYs");
    expect(png.readUInt32BE(41)).toBe(11811); // 300 points par pouce, en points par mètre
  }
  // Aucune impression sur les manches : pas de fichier pour elles.
  expect(names.filter((n) => n.startsWith("impressions/")).length).toBe(2);

  // Les exports de broderie du pack figurent dans l'historique du projet.
  const list = await page.request.get(`/api/projects/${id}/exports`);
  expect(((await list.json()).exports as { format: string }[]).map((e) => e.format).sort()).toEqual(["dst", "pes"]);
  expect(errors).toEqual([]);
});

test("atelier : vidéo de broderie (format vertical, motif brodé point par point puis vêtement en 3D)", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await signupApi(page);
  await page.goto("/studio/");
  await page.getByTestId("new-design").click();
  await page.getByTestId("demo-02-fleur").click();
  await page.waitForURL(/\/studio\/p\//);
  await waitSaved(page);
  const id = page.url().split("/p/")[1];
  await page.goto(`/studio/p/${id}/atelier`);
  await expect(page.getByTestId("atelier")).toBeVisible();
  await expect.poll(() => sample(page, "at-3d")).toBeGreaterThan(0);

  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 150_000 }), page.getByTestId("at-video").click()]);
  expect(download.suggestedFilename()).toMatch(/-broderie\.(mp4|webm)$/);
  const buf = await (await import("node:fs/promises")).readFile(await download.path());
  // Un vrai fichier vidéo : conteneur MP4 (« ftyp ») ou WebM (en-tête EBML), d'une taille plausible.
  const mp4 = buf.subarray(4, 8).toString("latin1") === "ftyp", webm = buf.readUInt32BE(0) === 0x1a45dfa3;
  expect(mp4 || webm).toBe(true);
  expect(download.suggestedFilename().endsWith(mp4 ? ".mp4" : ".webm")).toBe(true);
  expect(buf.length).toBeGreaterThan(60_000);
  // L'atelier est de nouveau disponible après l'enregistrement.
  await expect(page.getByTestId("at-export-status")).toHaveCount(0);
  await expect(page.getByTestId("at-video")).toBeEnabled();
  expect(errors).toEqual([]);
});
