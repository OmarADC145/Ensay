# Extending ENSAY

## Future connection readers

Start from the documented [provider boundary](PROVIDERS.md). Document the read operation, official permission, sandbox, terms, possible costs and revocation path. Implement a fixed provider destination and typed operation in a dedicated server module. Validate inputs and return only allowlisted metadata. Reuse public address validation and TLS identity checks. Keep one-shot credentials in memory, reject redirects and enforce response limits, timeout and cancellation. Never put credentials in projects, reports, logs or prompts. Test denied destinations, invalid credentials, disconnects and private output redaction. Require an authorized sandbox acceptance record before claiming compatibility. DNS ownership and website inspection must never confer provider grants. Source edits need a separate review boundary.

For a bounded extension start with [a v2 program](../examples/flows/guide.json). Validate with flowSchema and use the existing engine. Authority lives outside the program. Extensions that need a new HTTP method or arbitrary code require separate design and review. See [ProofBench](PROOFBENCH.md) for a fixture tutorial.

## Share a scenario

Export JSON from Scenario Studio. Review every step and remove identifying names. Include the expected outcome, required demo revision and seed in a repository README. Import through Studio or run `npm run cli -- run --scenario path.json`. Version 1 accepts a bounded vocabulary and rejects unknown keys. See [the scenario guide](SCENARIOS.md).

## Connect an agent with a proof

An experimental [MCP resource server](../packages/cli/proof-mcp.ts) provides a single offline summary from a file selected by the operator. Verify and review the capsule first. Configure a trusted MCP client with explicit absolute paths. The client may transmit context to its own provider or incur costs. Review its privacy and billing settings before connecting.

```json
{
  "mcpServers": {
    "ensay-proof": {
      "command": "node",
      "args": ["/absolute/Ensay/packages/cli/proof-mcp.ts", "/absolute/checkout.proof"]
    }
  }
}
```

This uses the [2025-11-25 lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle), [stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) and [resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources). Clients need resource support. After initialization, list and read `ensay://proof/summary`. The server validates one file on startup. Restart it to change the file. It exposes no executable tools or network listener. Each input line has a 64 KiB limit.

The projection contains the proof digest, structured scenario settings, outcomes, event indices, selected order statuses, finding severity and counts. It omits free-form text, screenshots and project identifiers. Even a correctly hashed document can be misleading. Use a local agent or the CLI alone when data must stay on the machine.

## Add an engine in source

Use the [Engine and EngineContext](../packages/protocol/index.ts) contracts. Validate the scenario and active lab before starting work. Enforce resource budgets and AbortSignal, emit typed events, save only masked PNGs and refer to a recorded event in every finding. Keep cleanup idempotent. Register a new engine with the runner and update the input schema, proof reader, dashboard, CLI and negative tests together. Breaking file changes require a new version and reader compatibility tests.

Engine and model adapter code is trusted, reviewed repository source. There is no downloaded code loading or community registry. A future extension manifest should declare the format, supported ENSAY range, capabilities, limits, provenance and tests. Granting privileges from an imported document is outside the design.
