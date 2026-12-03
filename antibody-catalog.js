/* Manufacturer-verified starter catalog. No network request is made by lookup(). */
(function (root) {
  "use strict";

  const cst = "Cell Signaling Technology";
  const invitrogen = "Invitrogen";
  const cstProduct = "https://www.cellsignal.com/products/";
  const invitrogenProduct = "https://www.thermofisher.com/antibody/product/";
  const secondaryLinks = {
    "A-11008": "Goat-anti-Rabbit-IgG-H-L-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-11008",
    "A-11001": "A-11001.html",
    "A-21429": "Goat-anti-Rabbit-IgG-H-L-Highly-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-21429",
    "A-21424": "Goat-anti-Mouse-IgG-H-L-Highly-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-21424",
    "A-11012": "Goat-anti-Rabbit-IgG-H-L-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-11012",
    "A-11005": "Goat-anti-Mouse-IgG-H-L-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-11005",
    "A-21244": "A-21244.html",
    "A-21235": "Goat-anti-Mouse-IgG-H-L-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-21235",
    "A-31571": "Donkey-anti-Mouse-IgG-H-L-Highly-Cross-Adsorbed-Secondary-Antibody-Polyclonal/A-31571",
  };
  const abcamProduct = "https://www.abcam.com/en-us/products/primary-antibodies/";

  const primary = (vendor, catalog, name, target, host, clone, conjugate, sourceUrl) =>
    ({ vendor, catalog, role: "primary", name, target, host, clone, conjugate, sourceUrl });
  const secondary = (catalog, host, species, conjugate, highly = false) => {
    const target = `${species} IgG (H+L)`;
    return {
      vendor: invitrogen, catalog, role: "secondary",
      name: `${host} anti-${target} ${highly ? "Highly " : ""}Cross-Adsorbed Secondary Antibody, ${conjugate}`,
      target, host, clone: "", conjugate,
      sourceUrl: invitrogenProduct + secondaryLinks[catalog],
    };
  };

  const records = [
    primary(cst, "3547", "Rab5 (C8B1) Rabbit Monoclonal Antibody", "Rab5", "Rabbit", "C8B1", "",
      cstProduct + "primary-antibodies/rab5-c8b1-rabbit-monoclonal-antibody/3547"),
    primary(cst, "9367", "Rab7 (D95F2) Rabbit Monoclonal Antibody", "Rab7", "Rabbit", "D95F2", "",
      cstProduct + "primary-antibodies/rab7-d95f2-rabbit-monoclonal-antibody/9367"),
    primary(cst, "17286", "Rab7 (D95F2) Rabbit Monoclonal Antibody (Alexa Fluor 555 Conjugate)",
      "Rab7", "Rabbit", "D95F2", "Alexa Fluor 555",
      cstProduct + "antibody-conjugates/rab7-d95f2-rabbit-monoclonal-antibody-alexa-fluor-555-conjugate/17286"),
    primary(cst, "17198", "Iba1/AIF-1 (E4O4W) Rabbit Monoclonal Antibody", "Iba1/AIF-1", "Rabbit", "E4O4W", "",
      cstProduct + "primary-antibodies/iba1-aif-1-e4o4w-rabbit-monoclonal-antibody/17198"),
    primary("Abcam", "ab5076", "Anti-Iba1 antibody - Microglia marker", "Iba1", "Goat", "", "",
      abcamProduct + "iba1-antibody-microglia-marker-ab5076"),
    secondary("A-11008", "Goat", "Rabbit", "Alexa Fluor 488"),
    secondary("A-11001", "Goat", "Mouse", "Alexa Fluor 488"),
    secondary("A-21429", "Goat", "Rabbit", "Alexa Fluor 555", true),
    secondary("A-21424", "Goat", "Mouse", "Alexa Fluor 555", true),
    secondary("A-11012", "Goat", "Rabbit", "Alexa Fluor 594"),
    secondary("A-11005", "Goat", "Mouse", "Alexa Fluor 594"),
    secondary("A-21244", "Goat", "Rabbit", "Alexa Fluor 647"),
    secondary("A-21235", "Goat", "Mouse", "Alexa Fluor 647"),
    secondary("A-31571", "Donkey", "Mouse", "Alexa Fluor 647", true),
  ];

  const trim = (value) => typeof value === "string" ? value.trim() : "";
  function vendorKey(value) {
    const canonical = trim(value).toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (["invitrogen", "thermofisher", "thermofisherscientific", "thermofisherinvitrogen", "molecularprobes",
         "lifetechnologies", "invitrogenthermofisher", "thermofisherscientificinvitrogen"].includes(canonical)) return "invitrogen";
    if (["cst", "cellsignaling", "cellsignalingtechnology", "cellsignalingtechnologyinc"].includes(canonical)) return "cellsignalingtechnology";
    return canonical;
  }

  function catalogKey(value, vendor) {
    const key = trim(value).toUpperCase();
    // Only collapse a verified vendor formatting variant, never strip a suffix or
    // use fuzzy matches (e.g., A-21428 is a product distinct from A-21429).
    if (vendor === "invitrogen" && /^A-?\d{5}$/.test(key)) return key.replace("-", "");
    if (vendor === "cellsignalingtechnology" && /^#\d+$/.test(key)) return key.slice(1);
    return key;
  }

  function searchUrl(vendor, catalog) {
    const url = new URL("https://scicrunch.org/resources/Antibodies/search");
    url.searchParams.set("q", [trim(vendor), trim(catalog)].filter(Boolean).join(" "));
    return url.href;
  }

  async function lookup({ vendor, catalog } = {}) {
    const sku = trim(catalog);
    if (!sku || sku.length > 100 || trim(vendor).length > 100) return { status: "not-found" };
    const key = vendorKey(vendor);
    const matches = records.filter((record) => {
      const brand = vendorKey(record.vendor);
      return (!trim(vendor) || brand === key) && catalogKey(sku, brand) === catalogKey(record.catalog, brand);
    }).map((record) => ({ ...record }));
    if (matches.length === 1) return { status: "found", record: matches[0] };
    if (matches.length > 1) return { status: "ambiguous", records: matches };
    return { status: "not-found", searchUrl: searchUrl(vendor, sku) };
  }

  root.antibodyCatalog = Object.freeze({ lookup });
})(typeof window === "object" ? window : globalThis);
