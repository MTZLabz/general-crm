# General CRM — local preparation copy

Sanitized preparation copy of an existing personal CRM. This is not an approved evaluation workspace or a from-scratch project. Repository: https://github.com/MTZLabz/general-crm.

## License

The project code is licensed under the [MIT License](LICENSE). Copyright (c) 2026 Lucas Barros.

Third-party geographical assets retain their original attribution and licensing: the Brazilian state boundaries and derived map paths are sourced from IBGE via [henriquemalvar/br-geojson](https://github.com/henriquemalvar/br-geojson), distributed under CC0. These assets are not relicensed by the project's MIT license.

## Run

Requires Node.js 22 or newer. No package installation is needed for this copy.

```sh
npm run check
npm start
```

Open http://127.0.0.1:4173. The application currently persists data in this browser's localStorage, not in a SQL database. Export JSON backups as needed. Only load fictional data.

## Preparation changes

- Original workbook, imported contacts, sales, expenses, archives and workbook-derived fixtures are excluded. The demo dataset is newly authored and entirely synthetic.
- Git history, hosting identity, project configuration and dependencies are excluded.
- The remote adapter is disabled, cloud configuration UI is removed, browser storage uses a separate namespace, and a Content Security Policy restricts network connections to the local origin.
- Existing SQL migration files are retained as source reference only; they are not executed or connected to any account.
- Self-contained costing, channel and partner checks are retained. Five workbook-dependent test files are excluded because they rely on the removed real dataset; their coverage must be rebuilt using synthetic fixtures before broader development.
- The interface is still largely Portuguese, and legacy catalog migration code remains. This is preparation, not a completed general-purpose CRM or an English-ready submission.

## Approval prerequisites

Lucas Barros has confirmed ownership of the project and authorized its publication under MIT. The repository is public and declares a permissive license, as required by the supplied C3 criterion; final acceptance remains subject to Meridian review. Link GitHub to Alignerr. Obtain Meridian approval and production access before beginning evaluation work.

## Database direction to confirm

The Taiga tool inventory has not been provided. Do not assume a bundled PostgreSQL or Supabase service. Prefer a local SQL database supported by the approved environment; PostgreSQL would reduce migration differences with Supabase, while SQLite is another possible local option. Neither is wired into this copy yet. Any later hosted integration must comply with evaluation rules and the stated handover terms.
