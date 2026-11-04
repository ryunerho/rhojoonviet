// 메모 검색어 처리 (Task 64). 메모 검색은 입력 통화와 관계없이 찾는다.

/**
 * 검색어를 글자 그대로 찾도록 LIKE 특수문자(역슬래시, `%`, `_`)를 이스케이프한다.
 * PostgREST는 `*`를 `%`로 바꾸고 이를 막을 방법이 없으므로 `*`는 한 글자 와일드카드(`_`)로 보낸다.
 * 이때 결과는 memoMatchesKeyword로 다시 거른다.
 */
export function toMemoLikePattern(keyword: string) {
  return keyword.replace(/[\\%_]/g, (character) => `\\${character}`).replace(/\*/g, "_");
}

/** 대소문자 차이를 무시하고 메모에 검색어가 그대로 들어 있는지 본다. */
export function memoMatchesKeyword(memo: string | null, keyword: string) {
  return Boolean(memo && memo.toLowerCase().includes(keyword.toLowerCase()));
}
