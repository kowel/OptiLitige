// Parcours d'agents en mode démonstration (données fictives, enregistrées dans le navigateur
// du test uniquement).
import { test, expect } from '@playwright/test';

// Ouvre le site sur une démonstration vierge
async function start(page) {
  await page.goto('/');
  await expect(page.getByText('Mode démonstration')).toBeVisible();
  // Attendre que la page réagisse aux clics
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
}
// Enseigne et transporteur : plus de présélection à la création, à choisir s'ils sont vides
async function pickBrandAndCarrier(form) {
  const brand = form.getByLabel('Enseigne *');
  if ((await brand.inputValue()) === '') await brand.selectOption('CYBERTEK');
  const carrier = form.getByLabel('Transporteur *');
  if ((await carrier.count()) && (await carrier.inputValue()) === '')
    await carrier.selectOption('COLISSIMO');
}
const view = (page, name) => page.locator('.view-tabs').getByRole('button', { name, exact: true });

test('La RC crée un litige ; l’alerte doublon apparaît pour une commande existante', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  const form = page.locator('form').filter({ hasText: 'Référence commande' });
  // Enseigne et transporteur : rien de présélectionné
  await expect(form.getByLabel('Enseigne *')).toHaveValue('');
  await expect(form.getByLabel('Transporteur *')).toHaveValue('');
  // N° de commande : exactement 7 chiffres
  const order = form.getByLabel('Référence commande *');
  for (const [v, ok] of [
    ['123456', false],
    ['CMD-123', false],
    ['1234567', true],
  ]) {
    await order.fill(v);
    expect(await order.evaluate((el) => el.checkValidity()), v).toBe(ok);
  }
  await form.getByLabel('Objet du litige *').fill('Test UI : écran fissuré');
  await form.getByLabel('Numéro de compte client *').fill('C000123');
  // Commande déjà utilisée par un dossier de démonstration → alerte doublon
  await form.getByLabel('Référence commande *').fill('1084752');
  await expect(page.getByText('Un litige existe déjà pour cette commande')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Créer quand même' })).toBeVisible();
  // Nouvelle commande : plus d'alerte
  await form.getByLabel('Référence commande *').fill('7000001');
  await expect(page.getByText('Un litige existe déjà pour cette commande')).toHaveCount(0);
  await form.getByLabel('Montant concerné par le litige (€) *').fill('349.90');
  await form.getByLabel('Description et éléments du client *').fill('Écran reçu fissuré.');
  // Enseigne « MAGASIN » : le choix du magasin apparaît et devient obligatoire
  await expect(form.getByLabel('Magasin *')).toHaveCount(0);
  await form.getByLabel('Enseigne *').selectOption('MAGASIN');
  await expect(form.getByLabel('Magasin *')).toHaveAttribute('required', '');
  await form.getByLabel('Magasin *').selectOption('NANTES');
  // Demandeur obligatoire, l'agent connecté par défaut
  await expect(form.getByLabel('Demandeur *')).toHaveAttribute('required', '');
  await expect(form.getByLabel('Demandeur *').locator('option:checked')).toContainText('(vous)');
  // Type de produit et type à l'ouverture : vides au départ, choix obligatoire
  for (const label of ['Type de produit *', 'Type à l’ouverture *']) {
    await expect(form.getByLabel(label)).toHaveValue('');
    await expect(form.getByLabel(label)).toHaveAttribute('required', '');
  }
  await form.getByRole('button', { name: 'Créer et transmettre' }).click();
  await expect(page.getByText('Dossier créé et transmis')).toHaveCount(0);
  await form.getByLabel('Type de produit *').selectOption('PC');
  await form.getByLabel('Type à l’ouverture *').selectOption({ index: 1 });
  await pickBrandAndCarrier(form);
  await form.getByLabel('BT (bon de transport) *').fill('BT-UI-0001');
  // Pièces jointes dès la création
  await form.locator('input[type=file][multiple]').setInputFiles({
    name: 'bon-de-livraison.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await expect(form.locator('.attachment-list')).toContainText('bon-de-livraison.pdf');
  await form.getByRole('button', { name: 'Créer et transmettre' }).click();
  await expect(page.getByText('Dossier créé et transmis').first()).toBeVisible();
  // Le dossier est dans la liste et la recherche le retrouve par n° de commande
  await page.getByLabel('Rechercher un dossier').fill('7000001');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr').first()).toContainText('Test UI : écran fissuré');
});

test('Circuit d’un avoir : demande RC puis validation par le service litige avec le n° ERP', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('tbody tr').first().click();
  const role = (name) =>
    page.locator('.detail-role-switcher').getByRole('button', { name, exact: true }).click();
  const avoirs = () =>
    page
      .locator('.detail-tabs')
      .getByRole('button', { name: /^Avoirs/ })
      .click();

  await role('Relation client');
  await avoirs();
  await page.getByRole('button', { name: 'Demander un avoir' }).click();
  const form = page.locator('.credit-form');
  // Motif « Inversion » proposé parmi les motifs de la famille légale (17/12/2026)
  await form.getByLabel('Famille de motif').selectOption('legal');
  await expect(form.locator('option', { hasText: /^Inversion$/ })).toHaveCount(1);
  await form.getByLabel('Famille de motif').selectOption('commercial');
  await form.getByLabel('Montant demandé (€)').fill('200');
  // Aucune validation par un responsable, quel que soit le montant
  await expect(form.getByText('un responsable doit valider')).toHaveCount(0);
  await form.getByRole('button', { name: 'Enregistrer la demande' }).click();
  const card = page.locator('.credit-card').first();
  await expect(card).toContainText('Demandé');

  // Le service litige fait l'avoir dans l'ERP puis le valide avec son numéro (une seule étape)
  await role('Service Litige');
  await avoirs();
  await card.getByLabel('N° d’avoir (ERP)').fill('AV-UI-0001');
  await card.getByRole('button', { name: 'Valider l’avoir' }).click();
  await expect(card).toContainText('Émis');
  await expect(card).toContainText('AV-UI-0001');
  // Résumé dans le traitement (partie 4), avec le numéro de l'ERP
  await expect(page.locator('.treatment .credit-summary')).toContainText('n° AV-UI-0001');
  // Tracé dans l'historique
  await page.locator('.detail-tabs').getByRole('button', { name: 'Historique' }).click();
  await expect(page.locator('.timeline')).toContainText('Avoir émis dans l’ERP : n° AV-UI-0001');
});

test('Filtres avancés et vue partagée par service', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  const rows = page.locator('tbody tr');
  const total = await rows.count();
  await page.getByRole('button', { name: /Plus de filtres/ }).click();
  await page.locator('.advanced-filters').getByLabel('Montant mini (€)').fill('1000');
  await expect(rows).not.toHaveCount(total);
  const filtered = await rows.count();

  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: /Enregistrer cette vue/ }).click();
  await page.getByPlaceholder('Nom de la vue').fill('UI gros montants');
  await page.locator('.list-tools-save').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByLabel('Mes vues')).toContainText('UI gros montants');

  // Invisible pour le service litige
  await view(page, 'Service Litige').click();
  await expect(page.getByLabel('Mes vues')).not.toContainText('UI gros montants');

  // De retour en RC : la vue réapplique les filtres
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: /Effacer les filtres avancés/ }).click();
  await expect(rows).toHaveCount(total);
  await page.getByLabel('Mes vues').selectOption({ label: 'UI gros montants' });
  await expect(rows).toHaveCount(filtered);
});

test('Période personnalisée dans Analyses litiges', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  const filter = page.locator('.analytics-filter-bar');
  await filter.getByLabel('Période d’ouverture').selectOption('custom');
  await expect(filter.getByLabel('Date de début')).toBeVisible();
  await filter.getByLabel('Date de début').fill('2020-01-01');
  await filter.getByLabel('Date de fin').fill('2020-01-02');
  await expect(page.locator('.analytics-summary strong').first()).toHaveText('0');
  await expect(
    page.locator('.stats-panel').filter({ hasText: 'Statistiques par transporteur' }),
  ).toContainText('du 01/01/2020 au 02/01/2020');
});

test('Analyses : les filtres enseigne et transporteur adaptent tout l’écran', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  const bar = page.locator('.analytics-filter-bar');
  await bar.getByLabel('Période d’ouverture').selectOption('99999');
  const total = Number(await page.locator('.analytics-summary strong').first().textContent());
  expect(total).toBeGreaterThan(1);
  const carrier = bar.getByLabel('Transporteur');
  const first = await carrier.locator('option').nth(1).getAttribute('value');
  await carrier.selectOption(first);
  await expect(bar).toContainText('1 filtre(s) actif(s)');
  const byCarrier = Number(await page.locator('.analytics-summary strong').first().textContent());
  expect(byCarrier).toBeLessThan(total);
  await expect(bar.locator('.afb-count b')).toHaveText(String(byCarrier));
  await bar.getByLabel('Enseigne').selectOption({ index: 1 });
  await expect(bar).toContainText('2 filtre(s) actif(s)');
  await bar.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect(page.locator('.analytics-summary strong').first()).toHaveText(String(total));
});

test('Apparence : mode clair / sombre et couleurs au choix, retenus au rechargement', async ({
  page,
}) => {
  await start(page);
  const html = page.locator('html');
  const menu = page.locator('.appearance-menu');
  const open = () => page.locator('.theme-toggle').click();
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await open();
  await menu.getByRole('radio', { name: 'Clair' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await menu.getByRole('radio', { name: 'Sombre' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  // Sombre par défaut : Minuit (bleu nuit profond)
  await expect(html).not.toHaveAttribute('data-dark', /./);
  const minuit = await bg();
  expect(minuit).not.toBe('rgb(248, 249, 252)');
  // Graphite : autre fond, gris presque neutre
  await menu.getByRole('radio', { name: /Graphite/ }).click();
  await expect(html).toHaveAttribute('data-dark', 'graphite');
  await expect.poll(bg).not.toBe(minuit);
  // Clair Ardoise
  await menu.getByRole('radio', { name: /Ardoise/ }).click();
  await menu.getByRole('radio', { name: 'Clair' }).click();
  await expect(html).toHaveAttribute('data-light', 'ardoise');
  await expect(html).toHaveAttribute('data-theme', 'light');
  // Retenus au rechargement, appliqués avant l'affichage
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-light', 'ardoise');
  await expect(html).toHaveAttribute('data-dark', 'graphite');
  // Retour aux réglages d'origine (le navigateur de test est en clair)
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await open();
  await menu.getByRole('radio', { name: /Violet/ }).click();
  await menu.getByRole('radio', { name: /Minuit/ }).click();
  await menu.getByRole('radio', { name: 'Auto' }).click();
  await expect(html).not.toHaveAttribute('data-light', /./);
  await expect(html).not.toHaveAttribute('data-dark', /./);
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('Paramètres réservés aux responsables ; service affiché à côté du nom', async ({ page }) => {
  await start(page);
  await view(page, 'Relation client').click();
  await expect(page.locator('.top-user')).toContainText('Relation client');
  await expect(page.getByRole('button', { name: 'Paramètres' })).toHaveCount(0);
  await view(page, 'Admin').click();
  await expect(page.locator('.top-user')).toContainText('Admin');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(page.getByRole('heading', { name: 'Types de litiges' })).toBeVisible();
  // Plus de choix du service en haut des paramètres
  await expect(page.locator('.view-tabs')).toHaveCount(0);
});

test('Analyses : résultats des litiges (fraudes, requalifications)', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  const panel = page.locator('.outcome-panel');
  await expect(panel).toContainText('Résultats des litiges');
  await expect(panel).toContainText('Fraudes');
  await expect(panel).toContainText('Requalifiés à la clôture');
});

test('Guide de prise en main : lien vers le guide complet', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: /Guide de prise en main/ }).click();
  await expect(page.getByRole('link', { name: /Ouvrir le guide complet/ })).toHaveAttribute(
    'href',
    /^https:\/\/claude\.ai\/artifact\//,
  );
});

test('Suivi de bout en bout, décision transporteur et expéditions', async ({ page }) => {
  await start(page);
  await view(page, 'Admin').click();
  await expect(page.locator('.top-user')).toContainText('Admin');
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  await page.getByRole('button', { name: 'Suivi de bout en bout' }).click();
  const table = page.locator('.tracking-table');
  await expect(table.locator('th').first()).toHaveText('N° de commande');
  await expect(table).toContainText('Statut transporteur');
  await expect(table.locator('.track-pill.ok').first()).toBeVisible();
  // Export avec les colonnes du suivi
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter' }).click();
  expect((await download).suggestedFilename()).toBe('optilitige-suivi-bout-en-bout.csv');

  // Responsable : décision du transporteur dans le traitement
  await page.getByRole('button', { name: 'Liste', exact: true }).click();
  await page.locator('tbody tr').filter({ hasText: 'Transport' }).first().click();
  await page.getByLabel('Décision du transporteur').selectOption('Refusé');
  await page.getByRole('button', { name: 'Enregistrer le traitement' }).click();
  await expect(page.getByText('Modifications enregistrées').first()).toBeVisible();

  // Statistiques : ratio litiges / expéditions (expéditions de démonstration)
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  const stats = page.locator('.stats-panel').filter({ hasText: 'Statistiques par transporteur' });
  await expect(stats).toContainText('Litiges / expéditions (%)');
  await expect(stats).toContainText('Refusés par le transporteur (%)');

  // Paramètres → Expéditions : importées de Welcometrack (à régler en démonstration)
  await page.getByRole('button', { name: 'Paramètres' }).click();
  const shipments = page.locator('.shipment-settings');
  await expect(shipments).toContainText('Import Welcometrack à régler');
  await expect(shipments).toContainText('COLISSIMO');
  await expect(shipments.getByRole('button', { name: 'Importer maintenant' })).toBeDisabled();
});

test('Tri des dossiers par date de déclaration', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  const firstRef = () => page.locator('tbody tr').first().locator('.row-sub b').textContent();
  const lastRef = () => page.locator('tbody tr').last().locator('.row-sub b').textContent();
  const newest = await firstRef();
  const oldest = await lastRef();
  await page.getByLabel('Tri').selectOption('asc');
  await expect(page.locator('tbody tr').first().locator('.row-sub b')).toHaveText(oldest);
  await expect(page.locator('tbody tr').last().locator('.row-sub b')).toHaveText(newest);
  // L'en-tête « Déclaré le » inverse aussi l'ordre
  await page.getByRole('button', { name: /Déclaré le/ }).click();
  await expect(page.getByLabel('Tri')).toHaveValue('desc');
  await expect(page.locator('tbody tr').first().locator('.row-sub b')).toHaveText(newest);
});

test('Un responsable corrige le montant et la commande d’un dossier', async ({ page }) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('tbody tr').first().click();
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifier les informations' });
  await dialog.getByLabel('Montant concerné par le litige (€) *').fill('2434.97');
  await dialog.getByLabel('Référence commande *').fill('CMD-CORRIGEE');
  await dialog.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.getByText('Informations du dossier modifiées').first()).toBeVisible();
  await expect(page.locator('.info-grid')).toContainText('CMD-CORRIGEE');
  await page.locator('.detail-tabs').getByRole('button', { name: 'Historique' }).click();
  await expect(page.locator('.timeline')).toContainText('Montant concerné par le litige');
  await expect(page.locator('.timeline')).toContainText('CMD-CORRIGEE');
});

test('Le bouton Modifier est réservé aux responsables', async ({ page }) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0);
});

test('Les compteurs de statut suivent la période ; message et accès à toute la période', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('7');
  const rows = page.locator('tbody tr');
  // « Tous » est la dernière des vues de base
  const tous = page.locator('.filter-tabs button').last().locator('span');
  await expect(page.locator('.filter-tabs button').last()).toContainText('Tous');
  await expect(tous).toHaveText(String(await rows.count()));
  await expect(page.locator('.period-note')).toContainText('en dehors ne sont pas affichés');
  await page.getByRole('button', { name: 'Voir toute la période' }).click();
  await expect(page.locator('.period-note')).toHaveCount(0);
  await expect(tous).toHaveText('12');
  await expect(rows).toHaveCount(12);
  // Bas de la liste : « Voir tous les dossiers » remet statut, filtres et période à zéro
  await page.locator('.period-picker select').first().selectOption('7');
  await page.locator('.filter-tabs button').first().click();
  await page
    .locator('.table-footer')
    .getByRole('button', { name: 'Voir tous les dossiers' })
    .click();
  await expect(page.locator('.filter-tabs button.active')).toContainText('Tous');
  await expect(page.locator('.period-note')).toHaveCount(0);
  await expect(rows).toHaveCount(12);
});

test('Retour à la liste : défilement jusqu’au dossier quitté et animation de sa ligne', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  const row = page.locator('tbody tr').nth(10);
  const id = await row.getAttribute('data-record-id');
  await row.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  const back = page.locator('tr[data-record-id="' + id + '"]');
  await expect(back).toHaveClass(/row-flash/);
  await expect(back).toBeInViewport();
});

test('Un dossier s’ouvre en haut de page ; enseignes en couleur', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  await expect(page.locator('tbody .brand-name[data-brand="grosbill"]').first()).toHaveCSS(
    'color',
    'rgb(209, 32, 43)',
  );
  await expect(page.locator('tbody .brand-name[data-brand="picata"]').first()).toHaveCSS(
    'color',
    'rgb(29, 138, 62)',
  );
  const row = page.locator('tbody tr').nth(11);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.locator('.detail-heading')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('Repères de montant réglables par un responsable (contour rouge)', async ({ page }) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  const panel = page.locator('.amount-alert-settings');
  await panel.getByLabel(/Contour orangé/).fill('500');
  await panel.getByLabel(/Contour rouge/).fill('1500');
  await panel.getByRole('button', { name: 'Enregistrer les repères' }).click();
  await expect(page.getByText('Modifications enregistrées').first()).toBeVisible();
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  // Démonstration : un dossier de 2 450 € est en rouge, un de 879 € en orange
  await expect(
    page.locator('tbody tr.very-high-amount').filter({ hasText: /2\s450,00/ }),
  ).toHaveCount(1);
  await expect(page.locator('tbody tr.high-amount').filter({ hasText: '879,00' })).toHaveCount(1);
});

test('Paramètres : ajouter une enseigne avec sa couleur, renommer un transporteur', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  // Nouvelle enseigne, proposée ensuite à la création
  const brandsCard = page
    .locator('.list-editor')
    .filter({ has: page.getByRole('heading', { name: 'Enseignes' }) });
  await brandsCard.getByLabel('Ajouter à Enseignes').fill('NOUVEAU CONTRAT');
  await brandsCard.getByRole('button', { name: 'Ajouter' }).click();
  await brandsCard.getByLabel('Couleur de NOUVEAU CONTRAT').fill('#8a2be2');
  await brandsCard.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Liste enregistrée').first()).toBeVisible();
  // Renommer un transporteur, aussi dans les anciens dossiers
  const carriersCard = page
    .locator('.list-editor')
    .filter({ has: page.getByRole('heading', { name: 'Transporteurs' }) });
  await carriersCard.getByLabel('Nom : TNT').fill('TNT FEDEX');
  await expect(carriersCard.getByText('Renommer aussi dans les anciens dossiers')).toBeVisible();
  await carriersCard.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Liste enregistrée').first()).toBeVisible();
  // L'enseigne est proposée à la création ; le transporteur renommé apparaît dans la liste
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('.period-picker select').first().selectOption('99999');
  await expect(page.locator('tbody')).toContainText('TNT FEDEX');
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  await expect(
    page.getByLabel('Enseigne *').locator('option', { hasText: 'NOUVEAU CONTRAT' }),
  ).toHaveCount(1);
});

test('Graphiques : format au choix et disposition déplaçable, retenus au rechargement', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  const brands = page.locator('[data-card="brands"]');
  await brands.getByRole('button', { name: 'Camembert' }).click();
  await expect(brands.locator('.ring-figure')).toBeVisible();
  // Disposition verrouillée par défaut : pas de flèches
  await expect(page.getByRole('button', { name: 'Avancer ce graphique' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Déplacer les graphiques' }).click();
  await brands.getByRole('button', { name: 'Avancer ce graphique' }).click();
  const order = () =>
    page.locator('.visual-slot').evaluateAll((els) => els.map((e) => e.getAttribute('data-card')));
  expect((await order()).indexOf('brands')).toBe(2);
  await page.getByRole('button', { name: 'Verrouiller la disposition' }).click();
  await expect(page.getByRole('button', { name: 'Avancer ce graphique' })).toHaveCount(0);
  // Retenu au rechargement (démonstration : enregistré dans le navigateur)
  await page.reload();
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  expect((await order()).indexOf('brands')).toBe(2);
  await expect(page.locator('[data-card="brands"] .ring-figure')).toBeVisible();
});

test('Fiche : suivi du colis affiché en haut (frise et historique)', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page
    .locator('tbody tr')
    .filter({ has: page.locator('.origin', { hasText: 'Transport' }) })
    .first()
    .locator('.row-title')
    .click();
  const panel = page.locator('.parcel-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.parcel-steps li')).toHaveCount(5);
  await expect(panel.locator('.parcel-events li').first()).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Page du transporteur' })).toHaveAttribute(
    'target',
    '_blank',
  );
  // Repliable, et retenu
  await panel.getByRole('button', { name: 'Masquer' }).click();
  await expect(panel.locator('.parcel-steps')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Afficher' }).click();
  await expect(panel.locator('.parcel-steps')).toBeVisible();
});

test('Suivre un dossier : les messages des autres arrivent dans « Abonnements »', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  const row = page.locator('tbody tr').first();
  const ref = (await row.locator('.row-sub b').textContent()).trim();
  await row.click();
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.getByRole('button', { name: 'Suivi', exact: true })).toBeVisible();

  // Un autre service écrit sur le dossier
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').filter({ hasText: ref }).first().click();
  await page.getByPlaceholder(/Écrivez votre commentaire/).fill('Le transporteur a répondu.');
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByText('Commentaire ajouté').first()).toBeVisible();

  // La RC est prévenue
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Notifications' }).click();
  const tab = page.locator('.notification-tabs').getByRole('tab', { name: /Abonnements/ });
  await expect(tab).toContainText('1');
  await tab.click();
  await expect(page.locator('.notifications')).toContainText('Nouveau message : ' + ref);
  await expect(page.locator('.notifications')).toContainText('Le transporteur a répondu.');
});

test('Ma journée, rappels, actions groupées, modèles de réclamation et rapport', async ({
  page,
}) => {
  await start(page);
  // L'outil s'ouvre sur « Ma journée »
  await expect(page.locator('h1')).toHaveText('Votre journée, par ordre de priorité.');
  await view(page, 'Service Litige').click();
  await expect(page.locator('.day-section').first()).toBeVisible();

  // Actions groupées : cocher deux dossiers et les suivre
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  const boxes = page.locator('tbody td.pick-col input');
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await expect(page.locator('.bulk-bar')).toContainText('2 dossier(s) sélectionné(s)');
  await page.locator('.bulk-bar').getByRole('button', { name: 'Suivre', exact: true }).click();
  await expect(page.getByText('Vous suivez 2 dossier(s)').first()).toBeVisible();
  // Changer de statut affiché vide la sélection (pas d'action sur des dossiers invisibles)
  await boxes.nth(0).check();
  await expect(page.locator('.bulk-bar')).toBeVisible();
  await page.locator('.filter-tabs button').nth(1).click();
  await expect(page.locator('.bulk-bar')).toHaveCount(0);
  await page.locator('.filter-tabs button').first().click();

  // Rappel personnel sur un dossier (date du jour → arrive tout de suite)
  await page.locator('tbody tr').filter({ hasText: 'Transport' }).first().click();
  await page.getByRole('button', { name: 'Me rappeler le…' }).click();
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }),
  );
  await page.locator('.reminder-form input[type=date]').fill(today);
  await page.locator('.reminder-form').getByLabel('Note (facultatif)').fill('Rappeler le client');
  await page.getByRole('button', { name: 'Programmer' }).click();
  await expect(page.locator('.reminder-chip')).toContainText('Rappeler le client');

  // Modèle de réclamation rempli avec le dossier
  await page.getByRole('button', { name: /^Transporteur/ }).click();
  // Le modèle remplit directement le cadre « Écrire un e-mail »
  const claim = page.locator('.transport-compose');
  await expect(claim.locator('input[maxlength="300"]')).toHaveValue(/LIT-/);
  await claim.locator('select').nth(1).selectOption({ label: 'Message libre (sans modèle)' });
  await expect(claim.locator('textarea')).toHaveValue('');
  await claim.locator('select').nth(1).selectOption({ index: 1 });
  await expect(claim.locator('textarea')).toHaveValue(/Notre référence de dossier : LIT-/);
  // Signature proposée sous le message (Paramètres → Signatures d’e-mail)
  await expect(claim.locator('.transport-signature-preview')).toContainText('Cordialement');

  // Le rappel apparaît dans « Ma journée »
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  await page.getByRole('button', { name: /Ma journée/ }).click();
  await expect(page.locator('#jour-reminders')).toContainText('Rappeler le client');
  await page.locator('#jour-reminders').getByRole('button', { name: 'Fait' }).click();
  await expect(page.locator('#jour-reminders')).toHaveCount(0);

  // Rapport PDF depuis Analyses
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  await page.getByRole('button', { name: 'Rapport (PDF)' }).click();
  await expect(page.locator('.report-sheet h1')).toHaveText('Rapport des litiges');
  await expect(page.locator('.report-tiles > div')).toHaveCount(9);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('.report-sheet')).toHaveCount(0);
});

test('Rythme des litiges : infobulle au survol, colonnes dans le cadre, vue par semaine', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: /Vue d’ensemble/ }).click();
  const chart = page.locator('.visual-line-chart');
  const card = chart.locator('xpath=ancestor::section[1]');
  // Survol d'un jour : infobulle avec les chiffres
  await chart.locator('.chart-hit').nth(5).hover();
  await expect(chart.locator('.chart-tooltip')).toContainText('Ouvertures');
  await expect(chart.locator('.chart-tooltip')).toContainText('Clôtures');
  // Colonnes : les barres restent entre l'axe et le bord droit
  await card.getByRole('button', { name: 'Colonnes' }).click();
  const box = await chart.locator('svg').boundingBox();
  const bars = await chart
    .locator('svg rect:not(.chart-hit)')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
  for (const [l, r] of bars) {
    expect(l).toBeGreaterThan(box.x + box.width * 0.04);
    expect(r).toBeLessThan(box.x + box.width * 0.98);
  }
  // Par semaine : 12 semaines, infobulle « Semaine… »
  await card.getByRole('button', { name: 'Par semaine' }).click();
  await expect(chart.locator('.chart-hit')).toHaveCount(12);
  await chart.locator('.chart-hit').last().hover();
  await expect(chart.locator('.chart-tooltip')).toContainText('Semaine en cours');
});

test('Rapport : période par dates et téléchargement du PDF', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: 'Analyses litiges' }).click();
  await page.getByRole('button', { name: 'Rapport (PDF)' }).click();
  await page.getByRole('button', { name: 'Par dates' }).click();
  await page.locator('.report-period').getByLabel('Du', { exact: true }).fill('2026-01-01');
  await page.locator('.report-period').getByLabel('au', { exact: true }).fill('2026-12-31');
  await expect(page.locator('.report-sheet header')).toContainText('Du 01/01/2026 au 31/12/2026');
  // Dates inversées : message, pas de rapport ni de téléchargement
  await page.locator('.report-period').getByLabel('Du', { exact: true }).fill('2027-01-05');
  await expect(page.locator('.report-period-error')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Télécharger le PDF' })).toBeDisabled();
  await page.locator('.report-period').getByLabel('Du', { exact: true }).fill('2026-01-01');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger le PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(
    'OptiLitige - Rapport des litiges - du 01-01-2026 au 31-12-2026.pdf',
  );
  const head = (await import('node:fs'))
    .readFileSync(await file.path())
    .subarray(0, 8)
    .toString();
  expect(head).toBe('%PDF-1.4');
});

test('Mode sombre : le panneau des notifications passe devant le tableau de bord', async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await page.getByRole('button', { name: /Vue d’ensemble/ }).click();
  await page.getByRole('button', { name: 'Notifications' }).click();
  const panel = page.locator('.notifications');
  await expect(panel).toBeVisible();
  const onTop = await panel.evaluate((p) => {
    const b = p.getBoundingClientRect();
    return [
      [b.left + 20, b.bottom - 20],
      [b.left + b.width / 2, b.top + b.height * 0.75],
    ].every(([x, y]) => p.contains(document.elementFromPoint(x, y)));
  });
  expect(onTop).toBe(true);
});

test('Relances transporteur : dates remplies seules, modifiables, « Relance faite »', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').filter({ hasText: 'Transport' }).first().click();
  const form = page.locator('.panel.treatment form');
  // Dates vides (nouveau dossier) : elles se remplissent à la saisie de la transmission
  await form.getByLabel('Prochaine relance').fill('');
  await form.getByLabel('Réponse attendue le').fill('');
  await form.getByLabel('Transmission au transporteur').fill('');
  await form.getByLabel('Transmission au transporteur').fill('2026-11-12');
  await expect(form.getByLabel('Prochaine relance')).toHaveValue('2026-11-19');
  await expect(form.getByLabel('Réponse attendue le')).toHaveValue('2026-11-27');
  // Modifiable à la main
  await form.getByLabel('Prochaine relance').fill('2026-11-16');
  await expect(form.getByLabel('Prochaine relance')).toHaveValue('2026-11-16');
  await form.getByRole('button', { name: 'Enregistrer le traitement' }).click();
  await expect(page.getByText('Modifications enregistrées').first()).toBeVisible();
  // « Relance faite » : prochaine relance = aujourd'hui + 7 jours
  await form.getByRole('button', { name: 'Relance faite' }).click();
  await expect(page.getByText(/Relance notée/).first()).toBeVisible();
  const expected = await page.evaluate(() => {
    const d = new Date(
      new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }) + 'T12:00:00Z',
    );
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  await expect(form.getByLabel('Prochaine relance')).toHaveValue(expected);
  // Guide en 5 étapes ; le traitement est rangé en volets
  await expect(page.locator('.treatment-guide li')).toHaveCount(5);
  await expect(page.locator('.panel.treatment h3')).toContainText([
    'Conclusion et responsabilité',
    'Côté transporteur',
    'Côté client',
    'Bilan et clôture',
  ]);
});

test('Aides : masquer et rouvrir (fiche et petites aides), choix retenu', async ({ page }) => {
  await start(page);
  // Petite aide de Ma journée
  await expect(page.locator('.help-tip', { hasText: 'Ma journée' })).toBeVisible();
  await page
    .locator('.help-tip', { hasText: 'Ma journée' })
    .getByRole('button', { name: 'Masquer l’aide' })
    .click();
  await expect(page.locator('.help-tip', { hasText: 'Ma journée' })).toHaveCount(0);
  await page.reload();
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await expect(page.getByRole('button', { name: 'Ouvrir l’aide' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Ouvrir l’aide' }).first().click();
  await expect(page.locator('.help-tip', { hasText: 'Ma journée' })).toBeVisible();

  // Fiche : la colonne « Qui fait quoi » se masque (onglet au bord droit) puis se rouvre
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').first().click();
  const guide = page.locator('.detail-guide');
  await expect(guide).toBeVisible();
  await guide.getByRole('button', { name: 'Masquer l’aide' }).click();
  await expect(guide).toHaveCount(0);
  await expect(page.locator('.help-dock')).toBeVisible();
  await page.locator('.help-dock').click();
  await expect(page.locator('.detail-guide')).toBeVisible();
  await expect(page.locator('.help-dock')).toHaveCount(0);
});

test('Clôturer : non fondé, faute du client proposée, transporteur hors de cause', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  // Liste des résultats d'origine pour ce test (démonstration neuve)
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Dossiers litiges' }).first().click();
  await page
    .locator('.view-tabs')
    .getByRole('button', { name: 'Service Litige', exact: true })
    .click();
  await page.locator('.period-picker select').first().selectOption('99999');
  await page
    .locator('tbody tr')
    .filter({ hasText: 'Pris en charge' })
    .first()
    .locator('.row-title')
    .click();
  await page.getByRole('button', { name: 'Clôturer le dossier' }).click();
  const dialog = page.locator('.modal');
  // Conclusion en deux questions (01/12/2026) : non fondé → faute du client proposée
  await dialog.getByLabel('Le litige est-il fondé ? *').selectOption('Livraison conforme');
  await expect(dialog.getByLabel('Qui est en faute ? *')).toHaveValue('Autre|Client');
  // « Échange » proposé comme solution pour le client (15/12/2026)
  await dialog.getByLabel('Solution pour le client *').selectOption('Échange');
  await dialog.getByRole('button', { name: 'Clôturer', exact: true }).click();
  await expect(page.locator('.treatment').getByLabel('Statut du dossier')).toHaveValue('Résolu');
  // Transporteur hors de cause : le volet le dit au lieu d'afficher la réclamation
  await expect(page.locator('.treatment').getByText(/rien à lui réclamer/)).toBeVisible();
  await expect(page.getByText('Dernière résolution : Non avéré')).toBeVisible();
});

test('Contentieux : espace des responsables, liaison au dossier, client récidiviste', async ({
  page,
}) => {
  await start(page);
  // Pas d'espace Contentieux pour la RC
  await view(page, 'Relation client').click();
  await expect(page.locator('.sidebar').getByRole('button', { name: /^Contentieux/ })).toHaveCount(
    0,
  );
  await view(page, 'Admin').click();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /^Contentieux/ })
    .click();
  // 4 contentieux, chacun à sa date ; ceux du même client se déplient sous chaque ligne
  await expect(page.locator('.ct-table tbody tr')).toHaveCount(4);
  // Plus récents d'abord par défaut, plus anciens au choix
  await expect(page.locator('.ct-table tbody tr').first()).toContainText('1084700');
  await page.getByLabel('Tri par date').selectOption('asc');
  await expect(page.locator('.ct-table tbody tr').first()).toContainText('1084687');
  // Contentieux relié à un dossier indemnisé par le transporteur : perte réelle
  await page.locator('.ct-table tbody tr').first().click();
  const loss = page.getByRole('group', { name: 'Perte réelle' });
  await expect(loss).toContainText('1 449,86 €');
  await expect(loss).toContainText('− 80,00 €');
  await expect(loss).toContainText('1 369,86 €');
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await page.getByLabel('Tri par date').selectOption('desc');
  // Commande en première colonne, type sans numéro
  const row = page.locator('.ct-table tbody tr').filter({ hasText: '1084739' });
  await expect(row.locator('.ct-type')).toHaveText('Signal Conso (DGCCRF)');
  // Le contentieux Signal Conso a un dossier litige sur la même commande : liaison proposée
  await expect(row).toContainText('À relier ?');
  await expect(row).toContainText('1 autre contentieux');
  await row.getByRole('button', { name: '1 autre contentieux' }).click();
  await expect(page.locator('.ct-table tbody tr.ct-child')).toContainText('1070011');
  await row.getByRole('button', { name: '1 autre contentieux' }).click();
  await expect(page.locator('.ct-table tbody tr.ct-child')).toHaveCount(0);
  await row.click();
  const dialog = page.getByRole('dialog', { name: 'Contentieux CT-2026-D0001' });
  await expect(dialog).toContainText(
    'Un dossier litige existe pour la commande 1084739 : LIT-2026-1283',
  );
  await expect(dialog).toContainText('Ce client a déjà 1 autre(s) contentieux');
  await dialog.getByRole('button', { name: 'Relier ce dossier' }).click();
  await expect(dialog).toContainText('Relié au dossier litige LIT-2026-1283');
  await expect(dialog.locator('.ct-history')).toContainText(
    'Relié au dossier litige LIT-2026-1283',
  );
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(row).toContainText('LIT-2026-1283');
  // Nouveau contentieux du même client, même type et même commande qu'un autre : signalé
  await page.getByRole('button', { name: 'Nouveau contentieux' }).click();
  const form = page.getByRole('dialog', { name: 'Nouveau contentieux' });
  await form.getByLabel('Type de contentieux *').selectOption('Médiation');
  await expect(form).toContainText('Délai légal de réponse : 21 jours');
  await form.getByLabel('Client (n° de compte)').fill('C102938');
  await form.getByLabel('N° de commande').fill('1070011');
  await expect(form).toContainText('Déjà un contentieux « Médiation » pour cette commande');
  // Le sous-sujet dépend du sujet
  await expect(form.getByLabel('Sous-sujet')).toBeDisabled();
  await form.getByLabel(/^Sujet/).selectOption('Rétractation');
  await form.getByLabel('Sous-sujet').selectOption('Frais de retour contestés');
  await form.getByLabel('Montant frais (€)').fill('14');
  // Message du client et réponse apportée, en plus du commentaire
  await form.getByLabel('Message client').fill('Je conteste les frais de retour.');
  await form.getByLabel('Réponse apportée au client').fill('Frais de retour remboursés.');
  await expect(form.getByLabel('Commentaire')).toBeVisible();
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await page.locator('.ct-table tbody tr').filter({ hasText: 'C102938' }).first().click();
  await expect(page.getByLabel('Message client')).toHaveValue('Je conteste les frais de retour.');
  // Pièces jointes : disponibles dans l'espace réel (la démo l'indique)
  await expect(page.locator('.ct-attachments')).toContainText(
    'stockées avec le contentieux et visibles par les admins',
  );
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Le nouveau contentieux du client : ses deux autres contentieux se déplient en dessous
  const lead = page.locator('.ct-table tbody tr').filter({ hasText: 'C102938' }).first();
  await expect(lead).toContainText('2 autres contentieux');
  await lead.getByRole('button', { name: '2 autres contentieux' }).click();
  await expect(page.locator('.ct-table tbody tr.ct-child')).toHaveCount(2);
  // Côté dossier litige : le contentieux relié apparaît
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /^Dossiers litiges/ })
    .click();
  await page.getByLabel('Rechercher un dossier').fill('1084739');
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('group', { name: 'Contentieux' })).toContainText('CT-2026-D0001');
});

test('Paramètres en deux parties ; listes des contentieux modifiables', async ({ page }) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.locator('.sidebar').getByRole('button', { name: 'Paramètres' }).click();
  // Partie litiges par défaut, partie contentieux à côté
  await expect(page.getByRole('tab', { name: 'Paramètres litiges' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Paramètres contentieux' }).click();
  // Nouvelle décision
  const decisions = page.locator('.list-editor').filter({ hasText: 'Décisions' });
  await decisions.getByLabel('Ajouter à Décisions').fill('Geste commercial');
  await decisions.getByRole('button', { name: 'Ajouter' }).click();
  await decisions.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Listes des contentieux enregistrées').first()).toBeVisible();
  // Nouveau sous-sujet pour le sujet Transporteur
  await page.getByLabel(/^Sous-sujets du sujet/).selectOption('Transporteur');
  const subs = page.locator('.list-editor').filter({ hasText: 'Sous-sujets : Transporteur' });
  await subs.getByLabel('Ajouter à Sous-sujets : Transporteur').fill('Colis bloqué en douane');
  await subs.getByRole('button', { name: 'Ajouter' }).click();
  await subs.getByRole('button', { name: 'Enregistrer' }).click();
  // Délai d'un type modifié
  await page.getByLabel('Délai légal en jours : Médiation').fill('30');
  await page.locator('.ct-kinds-editor').getByRole('button', { name: 'Enregistrer' }).click();
  // Les nouvelles valeurs sont proposées dans un nouveau contentieux
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /^Contentieux/ })
    .click();
  await page.getByRole('button', { name: 'Nouveau contentieux' }).click();
  const form = page.getByRole('dialog', { name: 'Nouveau contentieux' });
  await form.getByLabel('Type de contentieux *').selectOption('Médiation');
  await expect(form).toContainText('Délai légal de réponse : 30 jours');
  await form.getByLabel(/^Sujet/).selectOption('Transporteur');
  await form.getByLabel('Sous-sujet').selectOption('Colis bloqué en douane');
  await form.getByLabel(/^Décision/).selectOption('Geste commercial');
});

test('Analyses litiges et Analyses contentieux (responsables)', async ({ page }) => {
  await start(page);
  // Menu par rôle : RC sans Analyses litiges mais avec Ma data, vue d'ensemble en dernier ;
  // Responsable avec Analyses litiges, sans Équipe & accès ni Contentieux
  await view(page, 'Relation client').click();
  const menu = page.locator('.sidebar nav button');
  await expect(menu).toHaveText([/Ma journée/, /Dossiers litiges/, /Ma data/, /Vue d’ensemble/]);
  await page.locator('.sidebar').getByRole('button', { name: 'Ma data' }).click();
  await expect(page.locator('.my-data .analytics-summary')).toContainText('Dossiers créés');
  await view(page, 'Responsable').click();
  await expect(
    page.locator('.sidebar').getByRole('button', { name: 'Analyses litiges' }),
  ).toBeVisible();
  await expect(page.locator('.sidebar').getByRole('button', { name: /Équipe/ })).toHaveCount(0);
  await expect(
    page.locator('.sidebar').getByRole('button', { name: 'Analyses contentieux' }),
  ).toHaveCount(0);
  // Analyses litiges : montant des avoirs, trois délais, volume ou valeur
  await page.locator('.sidebar').getByRole('button', { name: 'Analyses litiges' }).click();
  await expect(page.locator('.analytics-summary')).toContainText('Montant des avoirs');
  await expect(page.locator('.analytics-summary')).toContainText('client / transporteur / dossier');
  await page
    .getByRole('group', { name: 'L’activité par enseigne : volume ou valeur' })
    .getByRole('button', { name: 'Valeur' })
    .click();
  await expect(page.locator('.stats-table thead').last()).toContainText(
    'Dossiers transmis au transporteur',
  );
  await expect(page.locator('.stats-table thead').last()).toContainText('Reste à notre charge (€)');
  // Récapitulatif d'un dossier au survol
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Dossiers litiges/ })
    .click();
  const recap = page.locator('tbody tr').first().locator('.dossier-recap');
  await recap.locator('button').hover();
  await expect(page.locator('.dossier-recap-card')).toBeVisible();
  await expect(page.locator('.dossier-recap-card')).toContainText('Commentaire à la création');
  await view(page, 'Admin').click();
  await page.locator('.sidebar').getByRole('button', { name: 'Analyses contentieux' }).click();
  await expect(page.locator('.analytics-summary')).toContainText('Contentieux de la période');
  await expect(page.locator('.analytics-summary')).toContainText('4');
  await expect(page.locator('.ct-dashboard')).toContainText('Évolution sur 12 mois');
  await expect(page.locator('.ct-money-table')).toContainText('Courrier recommandé');
  // Filtre par type : tout l'écran le suit
  await page.locator('.ct-dashboard-filter').getByLabel('Type').selectOption('Médiation');
  await expect(page.locator('.analytics-summary')).toContainText('1');
  await expect(page.locator('.ct-money-table tbody tr')).toHaveCount(2);
  // Rapport (PDF) des contentieux, avec les filtres de l'écran
  await page.getByRole('button', { name: 'Rapport (PDF)' }).click();
  const report = page.getByRole('dialog', { name: 'Rapport des contentieux' });
  await expect(report).toContainText('Contentieux reçus');
  await expect(report).toContainText('Perte réelle');
  await expect(report).toContainText('Filtres : Type : Médiation');
  const download = page.waitForEvent('download');
  await report.getByRole('button', { name: 'Télécharger le PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^OptiLitige - Rapport des contentieux - .+.pdf$/);
  const head = (await import('node:fs'))
    .readFileSync(await file.path())
    .subarray(0, 8)
    .toString();
  expect(head).toBe('%PDF-1.4');
  await report.getByRole('button', { name: 'Fermer' }).click();
});

test('Fenêtre : un clic commencé dedans et relâché dehors ne la ferme pas', async ({ page }) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  const modal = page.locator('.modal');
  await expect(modal).toBeVisible();
  // Appui dans le champ Objet, glisser jusqu'au voile, relâcher : la fenêtre reste
  const field = modal.getByLabel('Objet du litige *');
  await field.fill('Texte à sélectionner');
  const box = await field.boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(10, 300, { steps: 5 });
  await page.mouse.up();
  await expect(modal).toBeVisible();
  // Clic juste à côté de la zone blanche (marge de sécurité) : la fenêtre reste
  const edge = await modal.boundingBox();
  await page.mouse.click(edge.x - 12, edge.y + 200);
  await expect(modal).toBeVisible();
  // Clic franc sur le voile : la fenêtre se ferme
  await page.mouse.click(10, 300);
  await expect(modal).toHaveCount(0);
});

test('Fiche du dossier : téléchargement en PDF, comme à l’impression', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').nth(1).click();
  await expect(page.getByRole('button', { name: 'Imprimer' })).toBeVisible();
  const ref = (await page.locator('.eyebrow').first().textContent()).split('·')[0].trim();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger en PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(new RegExp('^' + ref + ' - .+\.pdf$'));
  const raw = (await import('node:fs')).readFileSync(await file.path()).toString('latin1');
  expect(raw.startsWith('%PDF-1.4')).toBe(true);
  expect(raw).toContain('(' + ref + ') Tj');
  expect(raw).toMatch(/\/Logo \d+ 0 R/);
});

test('N° de facture à la création, repris dans « Avoirs à traiter » avec compte et commande', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  const form = page.locator('form').filter({ hasText: 'Référence commande' });
  await form.getByLabel('Objet du litige *').fill('Test UI facture');
  await form.getByLabel('Numéro de compte client *').fill('C-UI-77');
  await form.getByLabel('Référence commande *').fill('7000002');
  await form.getByLabel('Numéro de facture').fill('FAC-UI-0001');
  await form.getByLabel('Montant concerné par le litige (€) *').fill('50');
  await form.getByLabel('Description et éléments du client *').fill('Test automatique.');
  await form.getByLabel('Type de produit *').selectOption('PC');
  await form.getByLabel('Type à l’ouverture *').selectOption({ index: 1 });
  await pickBrandAndCarrier(form);
  const bt = form.getByLabel('BT (bon de transport) *');
  if (await bt.count()) await bt.fill('BT-UI-FAC');
  await form.getByRole('button', { name: /Créer/ }).click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').filter({ hasText: 'Test UI facture' }).first().click();
  await page
    .locator('.detail-tabs')
    .getByRole('button', { name: /^Avoirs/ })
    .click();
  await page.getByRole('button', { name: 'Demander un avoir' }).click();
  const credit = page.locator('.credit-form');
  await credit.getByLabel('Montant demandé (€)').fill('20');
  await credit.getByRole('button', { name: 'Enregistrer la demande' }).click();
  await expect(page.locator('.credit-card').first()).toContainText('Demandé');
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  await view(page, 'Service Litige').click();
  await page
    .locator('.sidebar nav')
    .getByRole('button', { name: /Avoirs à traiter/ })
    .click();
  // 20 € : pas dans l’onglet « 1 000 € et plus » (ouvert par défaut), mais dans l’autre
  const card = page.locator('.credit-card').filter({ hasText: 'Test UI facture' });
  await expect(page.getByRole('tab', { name: /1 000 € et plus/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(card).toHaveCount(0);
  await page.getByRole('tab', { name: /Moins de 1 000 €/ }).click();
  await expect(card.locator('.credit-refs')).toContainText('Compte client : C-UI-77');
  await expect(card.locator('.credit-refs')).toContainText('Commande : 7000002');
  await expect(card.locator('.credit-refs')).toContainText('Facture : FAC-UI-0001');
  // Date de la demande bien visible en tête de carte (17/12/2026)
  await expect(card.locator('.credit-date')).toContainText(
    /Demandée le \d{2}\/\d{2}\/\d{4} · aujourd’hui/,
  );
  // Type d’avoir en pastille bien visible
  await expect(card.locator('.credit-kind-pill')).toHaveText(/Avoir partiel/i);

  // Suspicion de fraude posée sur le dossier : la demande passe dans son onglet (23/12/2026)
  const queue = page.locator('.sidebar nav').getByRole('button', { name: /Avoirs à traiter/ });
  const fraudTab = page.getByRole('tab', { name: /Suspicion de fraude/ });
  await expect(card.locator('.fraud-badge')).toHaveCount(0);
  await card.getByRole('button', { name: /Ouvrir le dossier/ }).click();
  const flag = page.getByRole('button', { name: 'Suspicion de fraude' });
  await flag.click();
  await queue.click();
  await page.getByRole('tab', { name: /Moins de 1 000 €/ }).click();
  await expect(card).toHaveCount(0);
  await fraudTab.click();
  await expect(card.locator('.fraud-badge')).toBeVisible();
  // Suspicion retirée : la demande revient dans l’onglet de son montant
  await card.getByRole('button', { name: /Ouvrir le dossier/ }).click();
  await flag.click();
  await queue.click();
  await page.getByRole('tab', { name: /Moins de 1 000 €/ }).click();
  await expect(card).toBeVisible();
});

test('Attribution : au créateur par défaut, ou à la personne choisie, sans quitter la file du Service Litige', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  const create = async (title, order, other) => {
    await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
    const form = page.locator('form').filter({ hasText: 'Référence commande' });
    await form.getByLabel('Objet du litige *').fill(title);
    await form.getByLabel('Numéro de compte client *').fill('C-UI-99');
    await form.getByLabel('Référence commande *').fill(order);
    await form.getByLabel('Montant concerné par le litige (€) *').fill('50');
    await form.getByLabel('Description et éléments du client *').fill('Test automatique.');
    await form.getByLabel('Type de produit *').selectOption('PC');
    await form.getByLabel('Type à l’ouverture *').selectOption({ index: 1 });
    await pickBrandAndCarrier(form);
    const bt = form.getByLabel('BT (bon de transport) *');
    if (await bt.count()) await bt.fill('BT-UI-ATT');
    const who = form.getByLabel('Attribué à *');
    await expect(who.locator('option:checked')).toContainText('(vous)');
    if (other) await who.selectOption({ index: 1 });
    const name = (await who.locator('option:checked').textContent()).split(/ \(vous\)| · /)[0];
    await form.getByRole('button', { name: /Créer/ }).click();
    return name.trim();
  };
  const me = await create('Test UI attribution moi', '7000011', false);
  const other = await create('Test UI attribution autre', '7000012', true);
  expect(other).not.toBe(me);

  // Service Litige : les deux dossiers restent à prendre en charge
  await view(page, 'Service Litige').click();
  await page
    .locator('.sidebar nav')
    .getByRole('button', { name: /Ma journée/ })
    .click();
  await expect(page.getByText('Test UI attribution moi').first()).toBeVisible();

  // Fiche : le nom de la personne attribuée est affiché dans le traitement
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  for (const [title, name] of [
    ['Test UI attribution moi', me],
    ['Test UI attribution autre', other],
  ]) {
    await page.locator('tbody tr').filter({ hasText: title }).first().click();
    await expect(page.getByLabel('Attribué à').locator('option:checked')).toHaveText(name);
    await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  }
});

test('Plusieurs envois : BT concernés et non concernés saisis à la création, repris dans la fiche', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  const form = page.locator('form').filter({ hasText: 'Référence commande' });
  await form.getByLabel('Objet du litige *').fill('Test UI plusieurs BT');
  await form.getByLabel('Numéro de compte client *').fill('C-UI-88');
  await form.getByLabel('Référence commande *').fill('7000003');
  await form.getByLabel('Montant concerné par le litige (€) *').fill('80');
  await form.getByLabel('Description et éléments du client *').fill('Test automatique.');
  await form.getByLabel('Type de produit *').selectOption('PC');
  await form.getByLabel('Type à l’ouverture *').selectOption({ index: 1 });
  await pickBrandAndCarrier(form);
  await form.getByLabel('La commande a plusieurs envois').check();
  await form.getByLabel('BT concernés par le litige 1').fill('6A111111111');
  await form.getByRole('button', { name: 'Ajouter un BT concerné' }).click();
  await form.getByLabel('BT concernés par le litige 2').fill('6A222222222');
  await form.getByLabel('BT non concernés 1').fill('6A333333333');
  await form.getByRole('button', { name: /Créer/ }).click();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  await page.locator('tbody tr').filter({ hasText: 'Test UI plusieurs BT' }).first().click();
  const info = page.locator('.info-grid');
  await expect(info).toContainText('6A111111111, 6A222222222');
  await expect(info).toContainText('BT non concernés');
  await expect(info).toContainText('6A333333333');
});

test('Bons de transport : la RC et le SAV en notent, chacun ne retire que les siens', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('tbody tr').first().click();
  const role = (name) =>
    page.locator('.detail-role-switcher').getByRole('button', { name, exact: true }).click();
  const tab = () =>
    page
      .locator('.detail-tabs')
      .getByRole('button', { name: /^Bons de transport/ })
      .click();
  const vouchers = page.locator('.vouchers');

  await role('Relation client');
  await tab();
  await vouchers.getByLabel('N° du bon de transport').fill('RC-UI-1');
  await vouchers.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(vouchers.locator('.voucher-list')).toContainText('RC-UI-1');
  await expect(vouchers.getByRole('button', { name: 'Retirer le bon RC-UI-1' })).toBeVisible();

  await role('SAV');
  await tab();
  await vouchers.getByLabel('N° du bon de transport').fill('SAV-UI-1');
  await vouchers.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(vouchers.locator('.voucher-list')).toContainText('SAV-UI-1');
  // Démonstration : RC et SAV partagent la même adresse fictive, le bouton reste donc visible
  // pour les deux bons ; la règle par auteur est vérifiée dans tests/transport-vouchers.test.mjs.

  await role('Service Litige');
  await tab();
  await expect(vouchers.getByRole('button', { name: 'Retirer le bon SAV-UI-1' })).toBeVisible();
});

test('Création : la saisie est gardée même en envoyant le formulaire avec Entrée', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Relation client').click();
  await page.getByRole('button', { name: 'Nouveau litige' }).first().click();
  const form = page.locator('form').filter({ hasText: 'Référence commande' });
  await form.getByLabel('Numéro de compte client *').fill('C-UI-77');
  await form.getByLabel('Référence commande *').fill('7000004');
  await form.getByLabel('Montant concerné par le litige (€) *').fill('42');
  await form.getByLabel('Description et éléments du client *').fill('Texte tapé puis envoyé.');
  await form.getByLabel('Type de produit *').selectOption('PC');
  await form.getByLabel('Type à l’ouverture *').selectOption({ index: 1 });
  await pickBrandAndCarrier(form);
  const bt = form.getByLabel('BT (bon de transport) *');
  if (await bt.count()) await bt.fill('BT-UI-ENTREE');
  // Dernier champ rempli puis Entrée tout de suite, sans quitter le champ
  const title = form.getByLabel('Objet du litige *');
  await title.fill('Test UI envoi par Entrée');
  await title.press('Enter');
  await expect(page.getByText('Dossier créé et transmis').first()).toBeVisible();
  await page.getByRole('button', { name: /Dossiers litiges/ }).click();
  const row = page.locator('tbody tr').filter({ hasText: 'Test UI envoi par Entrée' }).first();
  await row.click();
  await expect(page.getByText('Texte tapé puis envoyé.').first()).toBeVisible();
  await expect(page.locator('.info-grid')).toContainText('7000004');
});

test('Noël : neige, guirlande et traîneau, désactivables dans Apparence', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
  await start(page);
  // Navigateur piloté : rien par défaut (tests, captures du guide)
  await expect(page.locator('.noel-garland')).toHaveCount(0);
  await page.getByRole('button', { name: /Apparence/ }).click();
  const toggle = page.getByRole('switch', { name: /Décorations de Noël/ });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(page.locator('.noel-garland')).toBeVisible();
  await expect(page.locator('.noel-snow')).toBeVisible();
  // Le traîneau passe quelques secondes après l'ouverture, avec le compte à rebours
  await expect(page.locator('.noel-banner')).toHaveText('J-5 avant Noël', { timeout: 15000 });
  // Les clics passent au travers des décorations
  await expect(page.locator('.noel-snow')).toHaveCSS('pointer-events', 'none');
  // Autre onglet : plus aucune décoration ; retour sur l'onglet : elles reviennent
  const setHidden = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await expect(page.locator('.noel-garland')).toHaveCount(0);
  await expect(page.locator('.noel-snow')).toHaveCount(0);
  await setHidden(false);
  await expect(page.locator('.noel-garland')).toBeVisible();
  // Choix retenu au rechargement, puis désactivation
  await page.reload();
  await expect(page.locator('.noel-garland')).toBeVisible();
  await page.getByRole('button', { name: /Apparence/ }).click();
  await page.getByRole('switch', { name: /Décorations de Noël/ }).click();
  await expect(page.locator('.noel-garland')).toHaveCount(0);
});

test('Thème Bulle : invisible pour les autres, visite chantée quand il est activé', async ({
  page,
}) => {
  await start(page);
  // Compte de démonstration : pas la bonne personne, ni thème ni réglage
  await expect(page.locator('.bulle')).toHaveCount(0);
  await page.getByRole('button', { name: /Apparence/ }).click();
  await expect(page.getByRole('switch', { name: /Thème Bulle/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Forcé pour l'essai : notes, puis Bulle qui dit bonjour
  await page.evaluate(() => localStorage.setItem('optilitige-bulle', 'demo'));
  await page.reload();
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await expect(page.locator('.bulle-notes')).toBeAttached();
  await expect(page.locator('.bulle-say')).toContainText('Bonjour', { timeout: 15000 });
  await expect(page.locator('.bulle-notes')).toHaveCSS('pointer-events', 'none');
  // Les boutons restent cliquables pendant son passage
  await page.getByRole('button', { name: 'Dossiers litiges' }).first().click();
  await expect(page.locator('tbody tr').first()).toBeVisible();
});

test('Vue d’ensemble : filtres appliqués aux indicateurs, graphiques et derniers dossiers', async ({
  page,
}) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Vue d’ensemble/ })
    .click();
  const bar = page.getByRole('region', { name: 'Filtres de la vue d’ensemble' });
  const count = page.locator('.panel.dossiers .title-count span');
  const before = Number(await count.textContent());
  await bar.getByLabel('Enseigne').selectOption('CYBERTEK');
  await expect(bar).toContainText('1 filtre(s) actif(s)');
  // Tous les derniers dossiers sont de l'enseigne choisie, et il y en a moins
  await expect.poll(async () => Number(await count.textContent())).toBeLessThan(before);
  for (const row of await page.locator('.panel.dossiers tbody tr').all())
    await expect(row).toContainText('CYBERTEK');
  // Pas de choix de période dans cette barre
  await expect(bar.getByLabel('Période d’ouverture')).toHaveCount(0);
  // Une carte ouvre la liste avec les mêmes filtres
  await page.locator('.kpi-grid').getByText('Voir les dossiers').first().click();
  await expect(page.locator('.analytics-list-note')).toContainText('CYBERTEK');
  await page
    .locator('.analytics-list-note')
    .getByRole('button', { name: /Retirer ces filtres/ })
    .click();
  await expect(page.locator('.analytics-list-note')).toHaveCount(0);
  // De retour sur la Vue d'ensemble, le filtre est toujours là ; Réinitialiser le retire
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Vue d’ensemble/ })
    .click();
  await bar.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect.poll(async () => Number(await count.textContent())).toBe(before);
});

test('Analyses : filtre sur la conclusion à la clôture, repris dans la liste', async ({ page }) => {
  await start(page);
  await view(page, 'Admin').click();
  await page.locator('.sidebar').getByRole('button', { name: 'Analyses litiges' }).click();
  const bar = page.getByRole('region', { name: 'Filtres des analyses' });
  await expect(bar.getByLabel('Type à l’ouverture')).toBeVisible();
  await bar.getByLabel('Période d’ouverture').first().selectOption('99999');
  const count = bar.locator('.afb-count b');
  const before = Number(await count.textContent());
  await bar.getByLabel('Conclusion à la clôture').selectOption('Contestation de livraison');
  await expect(bar).toContainText('1 filtre(s) actif(s)');
  await expect.poll(async () => Number(await count.textContent())).toBeLessThan(before);
  expect(Number(await count.textContent())).toBeGreaterThan(0);
  // Pastille du filtre posé : un clic le retire ; un filtre replié reste compté sur le bouton
  const chip = bar.getByRole('button', { name: 'Conclusion à la clôture : Contestation' });
  await chip.click();
  await expect(count).toHaveText(String(before));
  await expect(chip).toHaveCount(0);
  await bar.getByLabel('Conclusion à la clôture').selectOption('Contestation de livraison');
  // Tous les filtres sont affichés, rangés par groupe
  for (const name of ['Dossier', 'Ouvert par', 'Litige', 'Suites données'])
    await expect(bar.getByRole('group', { name, exact: true })).toBeVisible();
  await expect(bar.locator('.afb-groups select')).toHaveCount(14);
  await bar.getByLabel('Priorité').selectOption('normal');
  // Barre réduite : filtres principaux seulement, mais la pastille reste ; choix retenu sur le poste
  await bar.getByRole('button', { name: 'Réduire les filtres' }).click();
  await expect(bar.locator('.afb-groups select')).toHaveCount(5);
  await expect(bar.getByLabel('Priorité', { exact: true })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: /^Priorité : / })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('optilitige-aide:barre-filtres'))).toBe(
    'masquee',
  );
  await bar.getByRole('button', { name: 'Afficher tous les filtres' }).click();
  await expect(bar.locator('.afb-groups select')).toHaveCount(14);
  await bar.getByRole('button', { name: /^Priorité : / }).click();
  await bar.getByRole('button', { name: /Voir les dossiers concernés/ }).click();
  await expect(page.locator('.analytics-list-note')).toContainText(
    'Conclusion à la clôture : Contestation de livraison',
  );
});

test('Suspicion de fraude : bouton de la fiche, étiquette et filtres', async ({ page }) => {
  await start(page);
  await view(page, 'Service Litige').click();
  await page.locator('.sidebar').getByRole('button', { name: 'Dossiers litiges' }).click();
  await page.locator('tbody tr').first().locator('.row-title').click();
  const flag = page.getByRole('button', { name: 'Suspicion de fraude' });
  await expect(flag).toHaveAttribute('aria-pressed', 'false');
  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  await expect(flag).toHaveAttribute('title', /Signalé par .+ Cliquer pour retirer/);
  await page.getByRole('button', { name: 'Retour aux dossiers' }).click();
  // Liste : étiquette sur la ligne, puis filtre
  await expect(page.locator('tbody .fraud-badge')).toHaveCount(1);
  await page.getByRole('button', { name: /Plus de filtres/ }).click();
  const filter = page.locator('.panel.dossiers').getByLabel('Suspicion de fraude');
  await filter.selectOption('yes');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await filter.selectOption('no');
  await expect(page.locator('tbody .fraud-badge')).toHaveCount(0);
  await filter.selectOption('');
  // Vue d'ensemble et Analyses litiges : même filtre dans la barre
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Vue d’ensemble/ })
    .click();
  const overview = page.getByRole('region', { name: 'Filtres de la vue d’ensemble' });
  await overview.getByLabel('Suspicion de fraude').selectOption('yes');
  await expect(overview.locator('.afb-count b')).toHaveText('1');
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Analyses litiges/ })
    .click();
  const analytics = page.getByRole('region', { name: 'Filtres des analyses' });
  await analytics.getByLabel('Suspicion de fraude').selectOption('yes');
  await expect(analytics.locator('.afb-count b')).toHaveText('1');
  // « Ma data » de la RC : même filtre
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Ma journée/ })
    .click();
  await view(page, 'Relation client').click();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: /Ma data/ })
    .click();
  await expect(page.locator('.my-data').getByLabel('Suspicion de fraude')).toBeVisible();
});
