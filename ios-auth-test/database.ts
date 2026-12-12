// Use the site's runtime connection, including the correct isolated preview branch.
import { getConnectionString } from "@netlify/database";
import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema.js";

export const db = drizzle(getConnectionString(), { schema });
