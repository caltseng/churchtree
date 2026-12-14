'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'auto-merge.yml'), 'utf8');
const scriptMarker = '          script: |\n';
const scriptStart = workflow.indexOf(scriptMarker);
assert.notEqual(scriptStart, -1, 'workflow must define a GitHub Script action');
const scriptLines = workflow
  .slice(scriptStart + scriptMarker.length)
  .trimEnd()
  .split(/\r?\n/);
assert(
  scriptLines.every((line) => line.length === 0 || line.startsWith('            ')),
  'GitHub Script must remain the final, consistently-indented workflow block',
);
const script = scriptLines.map((line) => line.slice(12)).join('\n');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const runWorkflowScript = new AsyncFunction('github', 'context', 'core', script);

function fixture(overrides = {}) {
  const calls = { listRuns: 0, merges: [], dispatches: [] };
  const pr = {
    number: 42,
    state: 'open',
    author_association: 'MEMBER',
    draft: false,
    user: { id: 7, login: 'writer' },
    base: { ref: 'main', repo: { full_name: 'owner/repo' } },
    head: { sha: 'current-head', ref: 'topic', repo: { id: 17, full_name: 'owner/repo' } },
    ...overrides.pr,
  };
  const run = {
    head_sha: 'current-head',
    head_branch: 'topic',
    head_repository: { id: 17 },
    run_number: 1,
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    updated_at: '2026-12-11T12:00:00Z',
    pull_requests: [],
    ...overrides.run,
  };
  const comment = {
    body: '/merge',
    created_at: '2026-12-11T12:01:00Z',
    user: { id: 7, login: 'writer' },
    ...overrides.comment,
  };
  const github = {
    rest: {
      pulls: {
        get: async () => ({ data: pr }),
        merge: async (request) => {
          calls.merges.push(request);
          return { data: { merged: true } };
        },
      },
      actions: {
        listWorkflowRuns: async (request) => {
          calls.listRuns += 1;
          assert.deepEqual(request, {
            owner: 'owner',
            repo: 'repo',
            workflow_id: 'site.yml',
            head_sha: pr.head.sha,
            event: 'pull_request',
            per_page: 100,
          });
          return { data: { workflow_runs: overrides.runs ?? [run] } };
        },
        createWorkflowDispatch: async (request) => calls.dispatches.push(request),
      },
    },
  };
  const context = {
    repo: { owner: 'owner', repo: 'repo' },
    payload: {
      issue: { number: 42, pull_request: {} },
      comment,
    },
  };
  const notices = [];
  const core = { info() {}, notice: (message) => notices.push(message) };
  return { calls, context, core, github, notices };
}

test('only the trusted PR author can request a merge', async () => {
  for (const overrides of [
    { comment: { user: { id: 8, login: 'other' } } },
    { pr: { author_association: 'CONTRIBUTOR' } },
    { pr: { state: 'closed' } },
    { pr: { head: { sha: 'current-head', repo: { full_name: 'fork/repo' } } } },
  ]) {
    const state = fixture(overrides);
    await runWorkflowScript(state.github, state.context, state.core);
    assert.equal(state.calls.merges.length, 0);
    assert.equal(state.calls.dispatches.length, 0);
  }
});

test('does not merge until the latest successful current-head check predates the request', async () => {
  for (const run of [
    { conclusion: 'failure' },
    { status: 'in_progress', conclusion: null },
    { head_sha: 'old-head' },
    { head_branch: 'other-topic' },
    { head_repository: { id: 18 } },
    { pull_requests: [{ number: 43 }] },
    { updated_at: '2026-12-11T12:02:00Z' },
    { updated_at: undefined },
  ]) {
    const state = fixture({ run });
    await runWorkflowScript(state.github, state.context, state.core);
    assert.equal(state.calls.merges.length, 0);
    assert.equal(state.calls.dispatches.length, 0);
  }

  const passedRun = {
    head_sha: 'current-head',
    head_branch: 'topic',
    head_repository: { id: 17 },
    run_number: 1,
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    updated_at: '2026-12-11T12:00:00Z',
    pull_requests: [{ number: 42 }],
  };
  const failedRerun = {
    ...passedRun,
    run_attempt: 2,
    conclusion: 'failure',
    updated_at: '2026-12-11T12:00:30Z',
  };
  const state = fixture({ runs: [passedRun, failedRerun] });
  await runWorkflowScript(state.github, state.context, state.core);
  assert.equal(state.calls.merges.length, 0);
  assert.equal(state.calls.dispatches.length, 0);
});

test('merges a green exact head without completed_at or PR linkage and dispatches main', async () => {
  const state = fixture();
  await runWorkflowScript(state.github, state.context, state.core);
  assert.equal(state.calls.listRuns, 1);
  assert.equal(state.calls.merges.length, 1);
  assert.equal(state.calls.merges[0].sha, 'current-head');
  assert.equal(state.calls.merges[0].merge_method, 'squash');
  assert.equal(state.calls.dispatches.length, 1);
  assert.equal(state.calls.dispatches[0].ref, 'main');
});

test('keeps the repository-wide opt-out', () => {
  assert.match(workflow, /vars\.MAIN_BRANCH_AUTOMERGE != 'false'/);
});
