# Third-party notices

Ghost AI bundles icons from the sources below. The generated file is `lib/generated/tech-icons.ts`; it is built by `scripts/generate-tech-icons.ts`, which records each icon's source.

## Component kind icons

The illustrated icons of the component kinds (`components/editor/kind-icons/`) are drawn for Ghost AI. They are not third-party artwork.

## Technology logos

- **SVG Logos** (gilbarbara/logos, through `@iconify-json/logos`).
  - License: CC0-1.0 (public domain dedication).
  - Use: the full-color logo of a technology, square variants only.
- **Simple Icons** (`simple-icons`).
  - License: CC0-1.0.
  - Use: the one-color logo when SVG Logos has no square logo. Icons carrying their own license are excluded by `npm run canvas:check`.

The logos are trademarks of their owners. Ghost AI shows them only to name the technology a component uses. It does not claim any endorsement.

## Cloud service icons

The icons are used unmodified: no cropping, flipping, rotating, distorting or recoloring. Each one names the service it stands for in an architecture diagram.

- **AWS Architecture Icons**
  - Source: package of 2026-07-31 (aws.amazon.com/architecture/icons).
  - Terms: AWS provides these toolkits and assets so that customers can create architecture diagrams.
- **Azure Public Service Icons V25**
  - Source: learn.microsoft.com/azure/architecture/icons.
  - Terms (Microsoft Terms of Use shipped in the package):
    - the icons may be used in architectural diagrams, training materials or documentation;
    - they must not be cropped, flipped or rotated, and their shape must not be distorted or changed.
- **Google Cloud icons** (core products and product icons)
  - Source: cloud.google.com/icons.
  - Terms: Google allows these icons to be used to reference Google Cloud products accurately, for instance in architecture diagrams.

Amazon Web Services, AWS and the AWS service names are trademarks of Amazon.com, Inc. or its affiliates. Microsoft, Azure and the Azure service names are trademarks of the Microsoft group of companies. Google Cloud and the Google Cloud service names are trademarks of Google LLC.

## Typefaces

- **Clash Grotesk** (Indian Type Foundry, through Fontshare).
  - License: ITF Free Font License (FFL), kept next to the files as `FFL.txt`.
  - Use: the home page headings, self-hosted and unmodified.
  - Not in this repository: the license forbids redistributing the font files, so `scripts/fetch-display-font.mjs` downloads them from Fontshare before `dev` and `build`.
