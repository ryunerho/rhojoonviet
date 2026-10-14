export type DbExcelScope = "all" | "range";

export type DbExcelRowError = {
  row: number | null;
  column: string | null;
  message: string;
};

export type DbExcelPreviewResponse = {
  supabaseConfigured: boolean;
  currency: string;
  scope: DbExcelScope;
  from: string | null;
  to: string | null;
  totalRows: number;
  validRows: number;
  errorRows: number;
  existingRowsToReplace: number;
  commitAuthorizationConfigured: boolean;
  previewToken: string | null;
  canCommit: boolean;
  errors: DbExcelRowError[];
};

export type DbExcelCommitResponse = {
  deletedRows: number;
  insertedRows: number;
};
