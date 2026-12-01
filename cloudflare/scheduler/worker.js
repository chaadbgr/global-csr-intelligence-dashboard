const DEFAULTS = {
  owner: "chaadbgr",
  repo: "global-csr-intelligence-dashboard",
  workflow: "hourly-csr-refresh-v2.yml",
  ref: "main",
  healthUrl: "https://chaadbgr.github.io/global-csr-intelligence-dashboard/dashboard_health.json",
  successWindowMinutes: 65,
  snapshotWindowMinutes: 70,
  failureCooldownMinutes: 30
};

const CRON_UTC = "0,15,30,45 * * * *";

function config(env, key, fallback) {
  const value = env[key];
  return value === undefined || value === null || value === "" ? fallback : value;
}

function jsonResponse(payload, status) {
  return new Response(JSON.stringify(payload, null, 2), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff"
    }
  });
}

function ageMinutes(timestamp) {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round((Date.now() - parsed) / 60000));
}

function isActive(run) {
  return !!run && ["queued", "in_progress", "waiting", "requested", "pending"].includes(run.status);
}

function safeRun(run) {
  if (!run) return null;
  return {
    id: run.id,
    event: run.event,
    status: run.status,
    conclusion: run.conclusion,
    created_at: run.created_at,
    updated_at: run.updated_at,
    html_url: run.html_url
  };
}

async function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, timeoutMs || 12000);
  try {
    return await fetch(url, Object.assign({}, options || {}, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function githubRequest(env, endpoint, options) {
  const owner = config(env, "GITHUB_OWNER", DEFAULTS.owner);
  const repo = config(env, "GITHUB_REPO", DEFAULTS.repo);
  const method = (options && options.method) || "GET";
  const url = "https://api.github.com/repos/" + owner + "/" + repo + endpoint;
  const headers = {
    "accept": "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "Global-CSR-Intelligence-Cloudflare-Scheduler"
  };
  if (env.GITHUB_TOKEN) headers.authorization = "Bearer " + env.GITHUB_TOKEN;
  if (options && options.body) headers["content-type"] = "application/json";

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, {
        method: method,
        headers: headers,
        body: options && options.body ? options.body : undefined
      }, 12000);

      if (response.status === 204) return { status: 204, data: null };
      const responseText = await response.text();
      let data = null;
      try { data = responseText ? JSON.parse(responseText) : null; } catch (_) {
        data = { message: responseText.slice(0, 500) };
      }

      if (response.ok) return { status: response.status, data: data };

      const retryable = [429, 500, 502, 503, 504].includes(response.status);
      const message = data && data.message ? data.message : response.statusText;
      lastError = new Error("GitHub API " + method + " returned HTTP " + response.status + ": " + message);
      if (!retryable || attempt === 3) throw lastError;

      const retryAfter = Number(response.headers.get("retry-after"));
      await wait(Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(5000, retryAfter * 1000)
        : attempt * 1500);
    } catch (error) {
      lastError = error;
      if (attempt === 3) throw lastError;
      if (error && error.message && error.message.indexOf("GitHub API ") === 0 &&
          !/HTTP (429|500|502|503|504)/.test(error.message)) {
        throw error;
      }
      await wait(attempt * 1500);
    }
  }
  throw lastError || new Error("GitHub API request failed.");
}

async function getWorkflowRuns(env) {
  const workflow = config(env, "GITHUB_WORKFLOW_FILE", DEFAULTS.workflow);
  const ref = config(env, "GITHUB_REF", DEFAULTS.ref);
  const endpoint = "/actions/workflows/" + encodeURIComponent(workflow) +
    "/runs?branch=" + encodeURIComponent(ref) + "&per_page=20";
  const result = await githubRequest(env, endpoint, { method: "GET" });
  const runs = result.data && Array.isArray(result.data.workflow_runs)
    ? result.data.workflow_runs.slice()
    : [];
  runs.sort(function (a, b) {
    return Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0);
  });
  return {
    runs: runs,
    active: runs.find(isActive) || null,
    latest: runs[0] || null
  };
}

async function getSnapshot(env) {
  const base = config(env, "DASHBOARD_HEALTH_URL", DEFAULTS.healthUrl);
  const url = new URL(base);
  url.searchParams.set("_scheduler_check", String(Date.now()));
  try {
    const response = await fetchWithTimeout(url.toString(), {
      method: "GET",
      headers: {
        "accept": "application/json",
        "cache-control": "no-cache"
      }
    }, 10000);
    if (!response.ok) {
      return { ok: false, http_status: response.status, age_minutes: null, generated_at_utc: null };
    }
    const health = await response.json();
    const generatedAt = health.generated_at_utc || health.generated_at || null;
    return {
      ok: true,
      status: health.overall_status || health.status || null,
      age_minutes: ageMinutes(generatedAt),
      generated_at_utc: generatedAt,
      run_id: health.run_id || null
    };
  } catch (error) {
    return {
      ok: false,
      error: error && error.name === "AbortError" ? "snapshot_request_timeout" : "snapshot_unavailable",
      age_minutes: null,
      generated_at_utc: null
    };
  }
}

async function inspect(env) {
  const results = await Promise.all([getWorkflowRuns(env), getSnapshot(env)]);
  const workflow = results[0];
  const snapshot = results[1];
  const latest = workflow.latest;
  const runAge = latest ? ageMinutes(latest.updated_at || latest.created_at) : null;
  return {
    workflow: workflow,
    snapshot: snapshot,
    latest_run_age_minutes: runAge,
    active_run: workflow.active,
    latest_run: latest
  };
}

async function scheduledRefresh(env, controller) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("Missing Cloudflare secret GITHUB_TOKEN. Add a fine-grained GitHub token with Actions read/write permission.");
  }

  const state = await inspect(env);
  const latest = state.latest_run;
  const now = new Date(controller && controller.scheduledTime ? controller.scheduledTime : Date.now());
  const summary = {
    event: "cloudflare_cron",
    cron_utc: controller && controller.cron ? controller.cron : CRON_UTC,
    scheduled_time_utc: now.toISOString(),
    latest_run: safeRun(latest),
    latest_run_age_minutes: state.latest_run_age_minutes,
    snapshot: state.snapshot
  };

  if (state.active_run) {
    console.log(JSON.stringify(Object.assign({}, summary, {
      action: "skipped_active_run",
      active_run: safeRun(state.active_run)
    })));
    return;
  }

  const successWindow = Number(config(env, "SUCCESS_WINDOW_MINUTES", DEFAULTS.successWindowMinutes));
  const snapshotWindow = Number(config(env, "SNAPSHOT_WINDOW_MINUTES", DEFAULTS.snapshotWindowMinutes));
  const failureCooldown = Number(config(env, "FAILURE_COOLDOWN_MINUTES", DEFAULTS.failureCooldownMinutes));

  const latestSucceeded = !!latest &&
    latest.status === "completed" &&
    latest.conclusion === "success";
  const runFresh = state.latest_run_age_minutes !== null &&
    state.latest_run_age_minutes <= successWindow;
  const snapshotFresh = state.snapshot.ok &&
    state.snapshot.age_minutes !== null &&
    state.snapshot.age_minutes <= snapshotWindow;

  if (latestSucceeded && runFresh && snapshotFresh) {
    console.log(JSON.stringify(Object.assign({}, summary, {
      action: "skipped_fresh",
      reason: "recent_success_and_fresh_published_snapshot"
    })));
    return;
  }

  const latestFailed = !!latest &&
    latest.status === "completed" &&
    latest.conclusion !== "success";
  if (latestFailed && state.latest_run_age_minutes !== null &&
      state.latest_run_age_minutes < failureCooldown) {
    console.log(JSON.stringify(Object.assign({}, summary, {
      action: "skipped_failure_cooldown",
      reason: "recent_failed_run_waiting_for_cooldown"
    })));
    return;
  }

  const workflow = config(env, "GITHUB_WORKFLOW_FILE", DEFAULTS.workflow);
  const ref = config(env, "GITHUB_REF", DEFAULTS.ref);
  const endpoint = "/actions/workflows/" + encodeURIComponent(workflow) + "/dispatches";
  await githubRequest(env, endpoint, {
    method: "POST",
    body: JSON.stringify({ ref: ref })
  });

  console.log(JSON.stringify(Object.assign({}, summary, {
    action: "dispatched",
    workflow: workflow,
    ref: ref,
    note: "GitHub accepted workflow_dispatch; completion is verified by the next health check."
  })));
}

export default {
  async scheduled(controller, env) {
    try {
      await scheduledRefresh(env, controller);
    } catch (error) {
      console.error(JSON.stringify({
        event: "cloudflare_cron",
        action: "failed",
        message: error && error.message ? error.message : String(error),
        scheduled_time_utc: new Date(controller && controller.scheduledTime ? controller.scheduledTime : Date.now()).toISOString()
      }));
      throw error;
    }
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET") {
      return jsonResponse({ error: "method_not_allowed" }, 405);
    }
    if (url.pathname !== "/" && url.pathname !== "/health") {
      return jsonResponse({ error: "not_found" }, 404);
    }

    try {
      const state = await inspect(env);
      const latest = state.latest_run;
      const tokenConfigured = !!env.GITHUB_TOKEN;
      return jsonResponse({
        service: "Global CSR Intelligence Cloudflare Scheduler",
        status: tokenConfigured ? "operational" : "needs_github_token",
        cron_utc: CRON_UTC,
        cron_ist: "Every 15 minutes at :30, :45, :00 and :15 IST",
        dispatches_only_when_stale: true,
        latest_workflow_run: safeRun(latest),
        latest_workflow_run_age_minutes: state.latest_run_age_minutes,
        active_workflow_run: safeRun(state.active_run),
        published_snapshot: state.snapshot,
        checked_at_utc: new Date().toISOString(),
        note: "A successful dispatch starts GitHub Actions; this endpoint reports the actual workflow run and published snapshot."
      }, tokenConfigured ? 200 : 503);
    } catch (error) {
      return jsonResponse({
        service: "Global CSR Intelligence Cloudflare Scheduler",
        status: "degraded",
        error: error && error.message ? error.message : "health_check_failed",
        checked_at_utc: new Date().toISOString()
      }, 503);
    }
  }
};
