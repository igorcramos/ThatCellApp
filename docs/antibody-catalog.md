# Antibody catalog autofill

The static Experimental Planning app includes a small **offline starter catalog**, with manufacturer product pages attached to every record. It is not a universal search or a recommendation about experimental application, antibody pairing, or dilution. Verify each item against the vial and product page. A miss always leaves the form editable and provides a link to the [Resource Identification Portal](https://docs.scicrunch.io/elasticsearch-metadata-services/resource-information-network-rin-services/research-resource-identifiers) for manual lookup.

## Behavior

- Search by catalog number; adding the manufacturer limits matches to that manufacturer. Catalogs can overlap across vendors. Results are exact among the verified records bundled in the app, and the brand/product label must be reviewed before saving.
- Only known formatting aliases are applied (for example, Invitrogen A21429 and A-21429). We do not strip package or formulation suffixes.
- The starter catalog includes 14 verified product identities from Cell Signaling Technology, Abcam, and Invitrogen. Unknown fields are blank. User corrections never change the bundled product.
- Lookup does not send data over the network. The optional registry link passes only the vendor and catalog number when clicked.

## What broader live look-up would require

The [Antibody Registry](https://www.antibodyregistry.org/faq) has a public full-text search API as identified in [ToolUniverse's open-source integration](https://zitniklab.hms.harvard.edu/ToolUniverse/en/_modules/tooluniverse/antibody_registry_tool.html). A GET request using the deployed app's Origin returned JSON but did not include `Access-Control-Allow-Origin` (2026-12-03). A browser-hosted client must not attempt to bypass that restriction. The public endpoint also returns loose matches, so the top hit is not safe for pre-filling a form.

For a broader search, either arrange supported browser access or add an authorized, authenticated application backend such as a Supabase Edge Function. Review the upstream provider's terms and documented data access first. That backend must use a fixed provider endpoint, bounded queries, strict manufacturer and exact SKU filtering, and return source provenance. Never place credentials in the GitHub Pages client or send sample names, clinical information, project records, wells, or the user's inventory to a catalog provider.

A production integration should require these checks before enabling the form button for live searches:

1. Obtain the provider's authorized API access through [SciCrunch's API key setup](https://docs.scicrunch.io/api-service-gateway-overview/getting-started-with-sparc-apis) and confirm permitted use and rate limits. The [Antibody Registry paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC9825422/) describes the public downloadable CSV as four fields; it does not establish open redistribution terms for full metadata. Use the published [SciCrunch search API](https://docs.scicrunch.io/api-service-gateway-overview/using-your-api-key) for the fuller record, rather than relying on the Registry UI's internal full-text route. In an exploratory request, adding the brand to the Registry UI API's full-text query returned no matches for known entries, and the exact entry was not on the first five results for catalog-only A-21429.
2. Use [Supabase authenticated user mode](https://supabase.com/docs/guides/functions/auth), server-only API credentials and an explicit allowed web Origin. Limit requests per user and upstream request time/response size. Do not forward authentication headers to the provider, store private data, or expose a general-purpose proxy.
3. Query an exact manufacturer-and-catalog index. Check variant handling, conflicting duplicates, incomplete upstream results, and role/target fields across vendors with real access. Require user selection for duplicates and leave missing or conflicting fields blank. Use stable RRID and manufacturer URLs as provenance. If no result can be confirmed, keep the starter catalog and manual form.
4. Test signed-in and signed-out requests on staging, then test from the deployed GitHub Pages origin before enabling the live frontend path. No backend is implemented or configured by this patch.
