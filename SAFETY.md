# Production safety audit

Each fingerprint covers the entire shipped module, including module initialization. Review changes to allocation, mutation, input validation and filesystem access before updating its fingerprint.

| Module | Reviewed SHA-256 | Boundary and evidence |
| --- | --- | --- |
| `src/index.ts` | `715823a458613b288c3f63990ad604a46c3243e430a0ea677253cebb4ab7492a` | [ARG] Re-exports only. Module initialization is covered by the reviews below. |
| `src/schema.ts` | `21829bf58760b5cb7da4f689ec65f423c17b4fbdeb52de9cbe195fa742cddb72` | [TEST] Validators accumulate local issue arrays and track unique configurations. Schema tests exercise malformed inputs, calendar dates, ledger pairing, suite issue paths, parity failures and missing configurations. |
| `src/prompts.ts` | `f84bc084b18564fb7a040aeadec4e15483fed84db4971887295699b00c7ffe76` | [TEST] Reads fixed package-relative templates. Rendering allocates local strings and checks for unresolved placeholders. Tests include literal dollar signs, unknown keys, malformed tokens and custom ledger destinations. |
| `src/stats.ts` | `45d9e6f6f656bdd226c6f6b6a614a93444cb4deed96a770140179c98a5d520bb` | [FUZZ] Sorts copies or local resampling buffers. The seeded PRNG mutates closure-local state. Distribution fuzzing checks ordering, finite-input guards and repeatability. [TEST] Compensated sums and scaled deviations use local scalars over the sorted copy. Tests cover extreme magnitudes, adjacent floats and both tails when quartiles coincide and reject invalid confidence levels and comparison thresholds. [FV] Exact quantile and ratio models cover mathematical properties. |
| `smithers/research-controversies.flow.tsx` | `f3f704b3a6f0d30e55e2ad463d7796310ef738ab35a3c305746b613f5b5d9c5f` | [ARG] Constructs stage metadata with a caller-selected output path. The factory performs no write. The downstream executor controls where that path can be written. |
