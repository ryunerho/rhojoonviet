type MemoSubmitKey = {
  key: string;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode: number;
};

export function shouldSubmitMemoOnEnter(event: MemoSubmitKey) {
  return (
    event.key === "Enter"
    && !event.shiftKey
    && !event.isComposing
    && event.keyCode !== 229
  );
}
