import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";

// Provide deterministic placeholder Supabase credentials for unit tests so
// browser/server Supabase client modules initialize cleanly without hitting a
// live Supabase instance.
process.env.VITE_SUPABASE_URL ||= "https://unit-test.supabase.co";
process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||=
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dW5pdC10ZXN0.signature";
process.env.SUPABASE_URL ||= process.env.VITE_SUPABASE_URL;
process.env.SUPABASE_PUBLISHABLE_KEY ||= process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY ||=
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature";

afterEach(() => {
  vi.restoreAllMocks();
});
