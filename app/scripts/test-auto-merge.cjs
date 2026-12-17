'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs
  .readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'auto-merge.yml'), 'utf8')
  .replace(/\r\n/g, '\n');
const scriptMarker = '          script: |\n';
const scriptStart = workflow.indexOf(scriptMarker);
assert.notEqual(scriptStart, -1, 'workflow must define a GitHub Script action');
const scriptLines = workflow
  .slice(scriptStart + scriptMarker.length)
  .trimEnd()
  .split('\n');
assert(
  scriptLines.every((line) => line.length === 0 || line.startsWith('            ')),
  'GitHub Script must remain the final, consistently-indented workflow block',
);
const script = scriptLines.map((line) => line.slice(12)).join('\n');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const runWorkflowScript = new AsyncFunction('github', 'context', 'core', script);
const mergedSha = 'a'.repeat(40);

function fixture(overrides = {}) {
  const calls = { merges: [], dispatches: [] };
  const pr = {
    number: 42,
    author_association: 'MEMBER',
    draft: false,
    user: { id: 7 },
    head: { sha: 'current-head', ref: 'topic', repo: { id: 17 } },
    ...overrides.pr,
  };
  const run = {
    event: 'pull_request',
    head_sha: 'current-head',
    head_branch: 'topic',
    head_repository: { id: 17 },
    pull_requests: [],
    ...overrides.run,
  };
  const review = {
    body: '/merge',
    state: 'COMMENTED',
    commit_id: 'current-head',
    user: { id: 7 },
    ...overrides.review,
  };
  let mergeStatus = overrides.mergeStatus;
  const github = {
    rest: {
      pulls: {
        list: async (request) => {
          assert.deepEqual(request, { owner: 'owner', repo: 'repo', state: 'open', base: 'main', head: 'owner:topic' });
          return { data: [pr] };
        },
        listReviews() {},
        merge: async (request) => {
          calls.merges.push(request);
          if (mergeStatus) throw Object.assign(new Error('Merge rejected'), { status: mergeStatus });
          return { data: { merged: true, sha: mergedSha } };
        },
      },
      actions: {
        createWorkflowDispatch: async (request) => {
          calls.dispatches.push(request);
          if (request.workflow_id === overrides.failedDispatch) throw new Error('Dispatch unavailable');
        },
      },
    },
    paginate: {
      async *iterator(method, request) {
        assert.equal(method, github.rest.pulls.listReviews);
        assert.equal(request.pull_number, pr.number);
        for (const data of overrides.pages ?? [[review]]) yield { data };
      },
    },
  };
  const context = {
    repo: { owner: 'owner', repo: 'repo' },
    payload: { repository: { id: 17 }, workflow_run: run },
  };
  const notices = [];
  const warnings = [];
  const core = { info() {}, notice: (message) => notices.push(message), warning: (message) => warnings.push(message) };
  return {
    calls,
    notices,
    warnings,
    execute: (event = 'pull_request') => {
      run.event = event;
      return runWorkflowScript(github, context, core);
    },
    allowMerge: () => {
      mergeStatus = undefined;
    },
  };
}

test('only a submitted Comment review from the trusted same-repo PR author authorizes a merge', async () => {
  for (const overrides of [
    { pages: [] },
    { review: { user: { id: 8 } } },
    { review: { state: 'APPROVED' } },
    { pr: { author_association: 'CONTRIBUTOR' } },
    { pr: { draft: true } },
    { pr: { head: { sha: 'current-head', repo: { id: 18 } } } },
    { run: { head_repository: { id: 18 } } },
  ]) {
    const state = fixture(overrides);
    await state.execute('pull_request_review');
    assert.equal(state.calls.merges.length, 0);
    assert.equal(state.calls.dispatches.length, 0);
  }
});

test('a later head needs its own request even when its checks succeed', async () => {
  for (const overrides of [{ run: { head_sha: 'old-head' } }, { review: { commit_id: 'old-head' } }]) {
    const state = fixture(overrides);
    await state.execute();
    assert.equal(state.calls.merges.length, 0);
  }
});

test('retries the same early request after branch protection allows the exact-head merge', async () => {
  const state = fixture({
    mergeStatus: 405,
    pages: [[], [{ user: { id: 7 }, state: 'COMMENTED', body: '/merge', commit_id: 'current-head' }]],
  });
  await state.execute();
  assert.equal(state.notices.length, 1);
  assert.equal(state.calls.dispatches.length, 0);

  state.allowMerge();
  await state.execute();
  assert.deepEqual(
    state.calls.merges.map(({ sha, merge_method }) => [sha, merge_method]),
    [
      ['current-head', 'squash'],
      ['current-head', 'squash'],
    ],
  );
  assert.deepEqual(state.calls.dispatches, [
    { owner: 'owner', repo: 'repo', workflow_id: 'site.yml', ref: 'main' },
    {
      owner: 'owner',
      repo: 'repo',
      workflow_id: 'browser-quarantine.yml',
      ref: 'main',
      inputs: { revision: mergedSha },
    },
  ]);
});

test('dispatches Site first and reports an advisory dispatch failure without blocking deployment', async () => {
  const state = fixture({ failedDispatch: 'browser-quarantine.yml' });
  await state.execute();
  assert.deepEqual(
    state.calls.dispatches.map(({ workflow_id }) => workflow_id),
    ['site.yml', 'browser-quarantine.yml'],
  );
  assert.equal(state.warnings.length, 1);
  assert.match(state.warnings[0], /advisory quarantine could not be dispatched.*Dispatch unavailable/);
});

test('does not dispatch deployment if the head changes during the merge attempt', async () => {
  const state = fixture({ mergeStatus: 409 });
  await state.execute();
  assert.equal(state.calls.dispatches.length, 0);
});

test('keeps the repository-wide opt-out', () => {
  assert.match(workflow, /vars\.MAIN_BRANCH_AUTOMERGE != 'false'/);
});
