-- L2 (docs/21 §10): CLAUDE.md quy định mọi hàm SECURITY DEFINER `set search_path = public, pg_temp`,
-- nhưng các migration cũ đặt `pg_catalog, public` (hoặc thêm `auth`). Đồng bộ mọi hàm DEFINER trong schema
-- public bằng ALTER FUNCTION (không viết lại thân hàm). pg_catalog luôn được tìm ngầm trước nên tên không
-- schema-qualify của pg_catalog vẫn chạy; các tham chiếu auth./vault./net. trong thân hàm đều đã qualify.
-- Duyệt động theo pg_proc để không sót hàm nào (kể cả hàm thêm sau đó trước migration này).
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and p.proconfig is distinct from array['search_path=public, pg_temp']
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.sig);
  end loop;
end $$;
