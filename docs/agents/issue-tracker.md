# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## 역할 분리 (`docs/TASKS.md`와의 관계)

- `docs/TASKS.md`는 프로젝트 전체의 **공식 작업 목록**이다. 작업의 등록·완료 판단은 여기서 한다.
- `.scratch/`는 기능별 **상세 이슈·요구사항 분석·작업 티켓**만 둔다. 스킬이 만든 티켓 번호가 공식 작업 번호가 되지 않는다.
- `.scratch`에서 중요한 상태 변화나 완료 결과가 생기면 필요한 경우에만 `docs/TASKS.md`에 한 항목으로 요약해 반영한다. 세부 내용은 `.scratch` 파일에 남긴다.
- 같은 작업을 두 문서에 각각 새 항목으로 등록하지 않는다. `docs/TASKS.md`에 항목이 있으면 `.scratch`에는 그 항목을 가리키는 링크만 둔다.
- `.scratch/`는 `.gitignore` 대상이며 커밋하지 않는다.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file (see `triage-labels.md` for the role strings)
- Comments and conversation history append to the bottom of the file under a `## Comments` heading

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.
