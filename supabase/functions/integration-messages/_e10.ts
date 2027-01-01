import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { parseOrReject, withContractHeaders } from "../_shared/contract-kit.ts";
import { getContractVersion } from "../_shared/contracts.ts";
import {
  IntegrationSendMediaV2Schema,
  IntegrationSendTextV2Schema,
} from "../_shared/request-contracts.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { requireEnv } from "../_shared/validation.ts";
export {};