# Command line

Start ENSAY separately. Use `node packages/cli/index.ts` for JSON on stdout, or `npm run --silent cli --`. Replace the uppercase placeholders below. Run help for arguments. Keep the marker private.

```sh
npm run --silent cli -- create "Field notes"
npm run --silent cli -- challenge PROJECT
# Start the fixture in a separate terminal and paste the marker there.
node apps/fixtures/index.ts tasks original 4173
# Continue in the first terminal.
npm run --silent cli -- connect PROJECT --port 4173 --revision original
npm run --silent cli -- health PROJECT
npm run --silent cli -- save PROJECT examples/flows/tasks.json
npm run --silent cli -- run --project PROJECT
npm run --silent cli -- inspect RUN
npm run --silent cli -- export RUN original.proof
npm run --silent cli -- verify original.proof
npm run --silent cli -- handoff original.proof
npm run --silent cli -- replay RUN
npm run --silent cli -- reproduce original.proof --project PROJECT
```

Reproduction is an explicit action. Local reproduction requires a matching authorized project and saved flow. Verify the application revision yourself. Use the [local repair procedure](LOCAL_APPS.md) to reconnect, repeat and compare.

```sh
npm run --silent cli -- gate PATCH_RUN --require local.v2.saved
npm run --silent cli -- compare RUN PATCH_RUN --gate
```

A gate rejection exits 2. Invalid input and client errors exit 1. Add --p95-ms to set a performance budget. A successful check only covers recorded observations. The CLI never edits a user's app. For a human-reviewed coding agent handoff use the typed summary and share it only after review. The stdio MCP process is limited to a single pinned capsule and resource ensay://proof/summary. It cannot run a repair.
