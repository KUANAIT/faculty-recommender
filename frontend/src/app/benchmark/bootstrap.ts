import { seedMockSession } from "./mockServices";

// Imported first by main.tsx. In `mock`/`bench` builds it signs in the mock admin before
// any store module reads localStorage; in normal builds the branch is removed at build time.
if (__DATA_SOURCE__ === "mock") seedMockSession();
