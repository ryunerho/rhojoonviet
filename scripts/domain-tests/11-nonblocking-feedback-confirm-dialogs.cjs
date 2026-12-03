/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { requireProject, rootDir, runTranspiledInContext, test } = require("./harness.cjs");

const FORBIDDEN_LIGHT_HARDCODES =
  /(?:^|[\s"])(bg-white(?:\/70)?|bg-slate-950\/35|bg-amber-50|bg-red-50|text-slate-950|text-slate-800|text-slate-700|text-slate-500|text-amber-900|text-amber-800|text-red-700|text-red-600|border-amber-200|ring-emerald-100|ring-slate-200)(?=[\s"])/;

test("완료 피드백 배너는 전체 화면을 막지 않는 상단 status 배너와 44px 닫기 버튼·시맨틱 토큰 계약을 충족한다", () => {
  const { TransactionSaveCompletePopup, saveCompletePopupProps } = requireProject(
    "components/transactions/transaction-save-complete-popup.tsx",
  );

  const savedHtml = renderToStaticMarkup(
    React.createElement(TransactionSaveCompletePopup, {
      ...saveCompletePopupProps("saved", {
        saved: "소비 내역이 기록되었습니다.",
        updated: "소비 내역이 수정되었습니다.",
        deleted: "소비 내역이 삭제되었습니다.",
      }),
      onClose: () => {},
    }),
  );

  // 전체 화면 차단 오버레이·배경 덮개 제거 및 비차단 래퍼 유지
  assert.doesNotMatch(savedHtml, /data-app-overlay/);
  assert.doesNotMatch(savedHtml, /\binset-0\b/);
  assert.match(savedHtml, /pointer-events-none/);
  assert.match(savedHtml, /pointer-events-auto/);
  assert.match(savedHtml, /role="status"/);
  assert.match(savedHtml, /aria-atomic="true"/);
  assert.match(savedHtml, /저장 완료/);
  assert.match(savedHtml, /소비 내역이 기록되었습니다\./);
  assert.match(savedHtml, /var\(--surface-elevated\)/);
  assert.match(savedHtml, /var\(--accent-soft\)/);
  assert.match(savedHtml, /var\(--accent-strong\)/);
  assert.doesNotMatch(savedHtml, FORBIDDEN_LIGHT_HARDCODES);

  // 명시적 닫기 버튼: 44px 터치 타겟 + focus-visible 링
  const closeButtonMatch = savedHtml.match(/<button\b[^>]*aria-label="[^"]*닫기"[^>]*>/);
  assert.ok(closeButtonMatch, "완료 배너에 명시적 닫기 버튼이 있어야 합니다");
  assert.match(closeButtonMatch[0], /\b(h-11|min-h-11)\b/);
  assert.match(closeButtonMatch[0], /\b(w-11|min-w-11)\b/);
  assert.match(closeButtonMatch[0], /focus-visible:/);

  // 삭제 완료(danger 톤) 계약
  const deletedHtml = renderToStaticMarkup(
    React.createElement(TransactionSaveCompletePopup, {
      ...saveCompletePopupProps("deleted", {
        saved: "계량기 수치가 기록되었습니다.",
        updated: "계량기 수치가 수정되었습니다.",
        deleted: "계량기 기록이 삭제되었습니다.",
      }),
      onClose: () => {},
    }),
  );
  assert.match(deletedHtml, /삭제 완료/);
  assert.match(deletedHtml, /계량기 기록이 삭제되었습니다\./);
  assert.match(deletedHtml, /var\(--danger-bg\)/);
  assert.match(deletedHtml, /var\(--danger-fg\)/);
  assert.doesNotMatch(deletedHtml, FORBIDDEN_LIGHT_HARDCODES);

  // 설명 생략(null) 시 제목만 표시 (알림 자동 분류 규칙 저장 완료 패턴)
  const ruleSavedHtml = renderToStaticMarkup(
    React.createElement(TransactionSaveCompletePopup, {
      title: "저장 완료",
      description: null,
      onClose: () => {},
    }),
  );
  assert.match(ruleSavedHtml, /저장 완료/);
  assert.doesNotMatch(ruleSavedHtml, /소비 내역이 기록되었습니다\./);
});

test("오프라인 상태 배너는 44px 재시도·지우기 버튼, 시맨틱 토큰, window.confirm 없는 ConfirmDialog 삭제 확인 계약을 충족한다", () => {
  const { PwaContext } = requireProject("components/pwa/pwa-provider.tsx");
  const { PwaStatusBanner } = requireProject("components/pwa/pwa-status-banner.tsx");
  assert.ok(PwaContext, "PwaContext가 경계 주입용으로 노출되어야 합니다");

  const rejectedEntry = {
    item: {
      clientTransactionId: "tx-rejected-1",
      spentDate: "2026-12-03",
      category: "식비",
      inputAmount: "50000",
      inputCurrency: "VND",
      memo: "쌀국수",
      queuedAt: "2026-12-03T01:00:00.000Z",
    },
    reason: "환율 정보가 없어 저장하지 못했습니다.",
  };

  const pwaState = {
    discardRejectedTransaction: async () => {},
    error: null,
    isOnline: true,
    outboxSupported: true,
    pendingCount: 2,
    queueTransaction: async () => {},
    rejectedTransactions: [rejectedEntry],
    retryPending: async () => {},
    syncing: false,
  };

  // 1) 실제 JSX 렌더: 44px 터치 타겟, 시맨틱 토큰, focus-visible 링
  const html = renderToStaticMarkup(
    React.createElement(PwaContext.Provider, { value: pwaState }, React.createElement(PwaStatusBanner)),
  );
  assert.match(html, /role="status"/);
  assert.doesNotMatch(html, FORBIDDEN_LIGHT_HARDCODES);

  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const retryButton = buttons.find((item) => item.includes("재시도"));
  const discardButton = buttons.find((item) => item.includes("지우기"));
  assert.ok(retryButton, "온라인 대기 항목이 있으면 재시도 버튼이 표시되어야 합니다");
  assert.ok(discardButton, "거절 항목이 있으면 지우기 버튼이 표시되어야 합니다");
  for (const button of [retryButton, discardButton]) {
    assert.match(button, /\b(h-11|min-h-11)\b/);
    assert.match(button, /focus-visible:/);
  }

  // 2) 상호작용: 지우기 클릭 시 window.confirm을 부르지 않고 ConfirmDialog(role="alertdialog")를 열어 취소/삭제 분기
  const { ConfirmDialog } = requireProject("components/ui/confirm-dialog.tsx");
  const discardedIds = [];
  const states = [];
  let stateIndex = 0;
  const jsx = (type, props) => ({ type, props });
  const context = vm.createContext({
    exports: {},
    window: {
      confirm: () => {
        throw new Error("window.confirm should not be called");
      },
    },
  });
  context.require = (request) => {
    if (request === "react") {
      return {
        useState: (initial) => {
          const idx = stateIndex++;
          if (!(idx in states)) states[idx] = typeof initial === "function" ? initial() : initial;
          return [
            states[idx],
            (next) => {
              states[idx] = typeof next === "function" ? next(states[idx]) : next;
            },
          ];
        },
      };
    }
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "lucide-react") return { CloudOff: "CloudOff", RefreshCw: "RefreshCw" };
    if (request === "@/components/pwa/pwa-provider") {
      return {
        usePwa: () => ({
          ...pwaState,
          discardRejectedTransaction: async (id) => {
            discardedIds.push(id);
          },
        }),
      };
    }
    if (request === "@/components/ui/confirm-dialog") return { ConfirmDialog };
    return requireProject(request.slice(2));
  };
  runTranspiledInContext("components/pwa/pwa-status-banner.tsx", context, { jsx: true });

  const renderTree = () => {
    stateIndex = 0;
    return context.exports.PwaStatusBanner();
  };
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) {
      node.forEach((child) => findAll(child, predicate, out));
      return out;
    }
    if (predicate(node)) out.push(node);
    findAll(node.props?.children, predicate, out);
    return out;
  };

  let tree = renderTree();
  assert.equal(findAll(tree, (n) => n.type === ConfirmDialog).length, 0);

  const discardBtnNode = findAll(tree, (n) => n.type === "button" && n.props?.children === "지우기")[0];
  assert.ok(discardBtnNode, "지우기 버튼 노드가 있어야 합니다");
  discardBtnNode.props.onClick();

  tree = renderTree();
  const dialogNode = findAll(tree, (n) => n.type === ConfirmDialog)[0];
  assert.ok(dialogNode, "지우기 클릭 시 ConfirmDialog가 열려야 합니다");

  // ConfirmDialog 실제 렌더 검증: role="alertdialog", 취소 버튼(좌측), 삭제 대상 상세 포함
  const dialogHtml = renderToStaticMarkup(React.createElement(ConfirmDialog, dialogNode.props));
  assert.match(dialogHtml, /role="alertdialog"/);
  assert.match(dialogHtml, /취소/);
  assert.match(dialogHtml, /50,000 VND/);
  assert.match(dialogHtml, /쌀국수/);
  assert.match(dialogHtml, /환율 정보가 없어 저장하지 못했습니다\./);

  // 취소 시 삭제 미호출 & 대화상자 닫힘
  dialogNode.props.onCancel();
  tree = renderTree();
  assert.equal(findAll(tree, (n) => n.type === ConfirmDialog).length, 0);
  assert.deepEqual(discardedIds, []);

  // 다시 열어 확인 시 정확히 해당 항목 ID 삭제 호출
  findAll(tree, (n) => n.type === "button" && n.props?.children === "지우기")[0].props.onClick();
  tree = renderTree();
  const confirmDialogNode = findAll(tree, (n) => n.type === ConfirmDialog)[0];
  confirmDialogNode.props.onConfirm();
  assert.deepEqual(discardedIds, ["tx-rejected-1"]);
  tree = renderTree();
  assert.equal(findAll(tree, (n) => n.type === ConfirmDialog).length, 0);
});

test("당겨서 새로고침은 비동기 확인창 경계값과 window.confirm 없는 ConfirmDialog 계약을 충족한다", async () => {
  const { refreshPageSafely } = requireProject("lib/pwa/pull-refresh.ts");

  // 1) 비동기 confirmDiscard: 취소 → cancelled, 확인 → reloading
  let reloads = 0;
  const cancelled = await refreshPageSafely({
    online: () => true,
    busy: () => false,
    dirty: () => true,
    confirmDiscard: async () => false,
    probe: async () => true,
    reload: () => {
      reloads += 1;
    },
  });
  assert.equal(cancelled, "cancelled");
  assert.equal(reloads, 0);

  const confirmed = await refreshPageSafely({
    online: () => true,
    busy: () => false,
    dirty: () => true,
    confirmDiscard: async () => true,
    probe: async () => true,
    reload: () => {
      reloads += 1;
    },
  });
  assert.equal(confirmed, "reloading");
  assert.equal(reloads, 1);

  // 2) 비동기 confirmDiscard 대기 도중 오프라인·busy 전환 시 새로고침 차단
  for (const stateChange of ["offline", "busy"]) {
    let waited = false;
    let blockedReloads = 0;
    const outcome = await refreshPageSafely({
      online: () => !(waited && stateChange === "offline"),
      busy: () => waited && stateChange === "busy",
      dirty: () => true,
      confirmDiscard: async () => {
        waited = true;
        return true;
      },
      probe: async () => true,
      reload: () => {
        blockedReloads += 1;
      },
    });
    assert.equal(outcome, stateChange);
    assert.equal(blockedReloads, 0);
  }

  // 3) PullToRefresh 컴포넌트: 상태 pill 시맨틱 토큰 및 ConfirmDialog 비동기 확인 연동
  const { PullToRefresh } = requireProject("components/layout/pull-to-refresh.tsx");
  const { ConfirmDialog } = requireProject("components/ui/confirm-dialog.tsx");
  const pillHtml = renderToStaticMarkup(
    React.createElement(PullToRefresh, { scrollRef: { current: null }, mode: "custom" }),
  );
  assert.match(pillHtml, /role="status"/);
  assert.doesNotMatch(pillHtml, FORBIDDEN_LIGHT_HARDCODES);

  const listeners = new Map();
  const fakeTarget = { closest: () => null, parentElement: null };
  const fakeScroller = {
    scrollTop: 0,
    querySelector: (selector) => {
      if (selector === '[data-pull-refresh-draft="true"]') return {};
      return null;
    },
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name),
  };

  const states = [];
  const refs = [];
  const cleanups = [];
  let stateIndex = 0;
  let refIndex = 0;
  let effectRan = false;
  let reloadCalls = 0;
  const jsx = (type, props) => ({ type, props });

  class FakeElement {}
  Object.setPrototypeOf(fakeTarget, FakeElement.prototype);

  const context = vm.createContext({
    exports: {},
    Element: FakeElement,
    Node: FakeElement,
    AbortController,
    performance: { now: () => 1000 },
    navigator: { onLine: true },
    getComputedStyle: () => ({ overflowY: "visible", overflowX: "visible" }),
    document: {
      documentElement: fakeScroller,
      activeElement: null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    fetch: async () => ({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      body: { cancel: async () => {} },
    }),
    window: {
      scrollY: 0,
      innerHeight: 844,
      visualViewport: null,
      location: {
        href: "http://localhost:3000/",
        reload: () => {
          reloadCalls += 1;
        },
      },
      confirm: () => {
        throw new Error("window.confirm should not be called");
      },
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame: (cb) => {
        cb();
        return 1;
      },
      cancelAnimationFrame: () => {},
      setTimeout: () => 1,
      clearTimeout: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
  context.require = (request) => {
    if (request === "react") {
      return {
        useEffect: (fn) => {
          if (!effectRan) {
            effectRan = true;
            const cleanup = fn();
            if (typeof cleanup === "function") cleanups.push(cleanup);
          }
        },
        useRef: (initial) => {
          const idx = refIndex++;
          if (!(idx in refs)) refs[idx] = { current: initial };
          return refs[idx];
        },
        useState: (initial) => {
          const idx = stateIndex++;
          if (!(idx in states)) states[idx] = typeof initial === "function" ? initial() : initial;
          return [
            states[idx],
            (next) => {
              states[idx] = typeof next === "function" ? next(states[idx]) : next;
            },
          ];
        },
      };
    }
    if (request === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (request === "lucide-react") return { ArrowDown: "ArrowDown", LoaderCircle: "LoaderCircle" };
    if (request === "@/components/ui/confirm-dialog") return { ConfirmDialog };
    return requireProject(request.slice(2));
  };
  runTranspiledInContext("components/layout/pull-to-refresh.tsx", context, { jsx: true });

  const renderTree = () => {
    stateIndex = 0;
    refIndex = 0;
    return context.exports.PullToRefresh({ scrollRef: { current: fakeScroller }, mode: "custom" });
  };
  const findAll = (node, predicate, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) {
      node.forEach((child) => findAll(child, predicate, out));
      return out;
    }
    if (predicate(node)) out.push(node);
    findAll(node.props?.children, predicate, out);
    return out;
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  renderTree();
  const triggerPull = async () => {
    listeners.get("touchstart")({ touches: [{ clientX: 100, clientY: 10, identifier: 1 }], target: fakeTarget });
    listeners.get("touchmove")({
      touches: [{ clientX: 100, clientY: 220, identifier: 1 }],
      cancelable: true,
      preventDefault: () => {},
    });
    listeners.get("touchend")({ touches: [] });
    await flush();
    await flush();
  };

  // 당겨서 놓기 → ConfirmDialog 열림 → 취소 시 reload 없음
  await triggerPull();
  let tree = renderTree();
  let dialogNode = findAll(tree, (n) => n.type === ConfirmDialog)[0];
  assert.ok(dialogNode, "미저장 입력 상태에서 당겨서 새로고침 시 ConfirmDialog가 열려야 합니다");

  const dialogHtml = renderToStaticMarkup(React.createElement(ConfirmDialog, dialogNode.props));
  assert.match(dialogHtml, /role="alertdialog"/);
  assert.match(dialogHtml, /취소/);
  assert.match(dialogHtml, /새로고침/);

  dialogNode.props.onCancel();
  await flush();
  tree = renderTree();
  assert.equal(findAll(tree, (n) => n.type === ConfirmDialog).length, 0);
  assert.equal(reloadCalls, 0);

  // 다시 당겨서 놓기 → 확인 시 reload 1회 호출
  await triggerPull();
  tree = renderTree();
  dialogNode = findAll(tree, (n) => n.type === ConfirmDialog)[0];
  assert.ok(dialogNode, "재시도 시 다시 ConfirmDialog가 열려야 합니다");
  dialogNode.props.onConfirm();
  await flush();
  assert.equal(reloadCalls, 1);

  cleanups.forEach((fn) => fn());
});

test("앱 소스 전체에서 브라우저 기본 window.confirm을 사용하지 않는다", () => {
  const sourceDirs = ["app", "components", "lib"];
  const offenders = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) continue;
      const content = fs.readFileSync(fullPath, "utf8");
      if (/\b(?:window|globalThis)\.confirm\s*\(/.test(content)) {
        offenders.push(path.relative(rootDir, fullPath));
      }
    }
  }

  sourceDirs.forEach((rel) => walk(path.join(rootDir, rel)));
  assert.deepEqual(offenders, []);
});
