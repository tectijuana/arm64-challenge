declare namespace Cloudflare {
  interface Env {
    ARM64_OWNER_EMAIL?: string;
    ARM64_JORNADA_01_WINDOW?: string;
    ARM64_EVALUATOR_TOKEN?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
