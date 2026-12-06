# Production safety audit

Each fingerprint covers the entire shipped module, including module initialization. Review changes to allocation, mutation, input validation and filesystem access before updating its fingerprint.

| Module | Reviewed SHA-256 | Boundary and evidence |
| --- | --- | --- |
| `src/index.ts` | `715823a458613b288c3f63990ad604a46c3243e430a0ea677253cebb4ab7492a` | [ARG] Re-exports only. Module initialization is covered by the reviews below. |
| `src/schema.ts` | `7d91185b3b9b3c52ed063bb0c8dd7f3fc3c5a404fbe4c1ae59bbc3720e2434ce` | [TEST] Validators accumulate local issue arrays and track unique configurations. Schema tests exercise malformed inputs, parity failures and missing configurations. |
| `src/prompts.ts` | `3caf7ed5f6674aef1d71474282e6782b59c355d1501dc1619f53dc14340b20cd` | [TEST] Reads fixed package-relative templates. Rendering allocates local strings and checks for unresolved placeholders. Prompt tests cover missing values and invalid parameters. |
| `src/stats.ts` | `1e303c696a145f2ee3040c2a49f1a43d47480b85f21914813b4973dc175d9369` | [FUZZ] Sorts copies or local resampling buffers. The seeded PRNG mutates closure-local state. Distribution fuzzing checks ordering, finite-input guards and repeatability. [FV] Exact quantile and ratio models cover mathematical properties. |
| `smithers/research-controversies.flow.tsx` | `59fe1ff785984970281c63adce402909ee8a95eec100f8feacb6cbdbcf72768e` | [ARG] Constructs stage metadata with a caller-selected output path. The factory performs no write. The downstream executor controls where that path can be written. |
