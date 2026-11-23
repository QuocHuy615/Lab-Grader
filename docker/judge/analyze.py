"""Trusted bounded AST extraction. Input/output are data, never executable code."""
import json
import re
import sys
from clang import cindex

SOURCE = "/work/submission.cpp"


def qualified(cursor):
    parts = []
    while cursor and cursor.kind != cindex.CursorKind.TRANSLATION_UNIT:
        if cursor.spelling:
            parts.append(cursor.spelling)
        cursor = cursor.semantic_parent
    name = "::".join(reversed(parts))
    return name if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*(::[A-Za-z_][A-Za-z0-9_]*)*", name) else None


def main():
    source = sys.stdin.buffer.read(65537)
    if len(source) > 65536:
        raise ValueError()
    source.decode("utf-8", "strict")
    with open(SOURCE, "wb") as out:
        out.write(source)
    tu = cindex.Index.create().parse(SOURCE, args=["-std=c++17", "-x", "c++"],
        options=cindex.TranslationUnit.PARSE_DETAILED_PROCESSING_RECORD)
    if sys.argv[1:] == ["--comments"]:
        # Offsets refer to original UTF-8 bytes, including physical line splices.
        # Keep newlines so provider evidence still refers to physical source lines.
        file = tu.get_file(SOURCE)
        extent = cindex.SourceRange.from_locations(
            cindex.SourceLocation.from_offset(tu, file, 0),
            cindex.SourceLocation.from_offset(tu, file, len(source)))
        clean = bytearray(source)
        for token in tu.get_tokens(extent=extent):
            if token.kind == cindex.TokenKind.COMMENT:
                for offset in range(token.extent.start.offset, token.extent.end.offset):
                    if clean[offset] not in (10, 13):
                        clean[offset] = 32
        print(json.dumps({"code": clean.decode("utf-8")}, separators=(",", ":")))
        return
    if sys.argv[1:]:
        raise ValueError()
    if any(d.severity >= cindex.Diagnostic.Error for d in tu.diagnostics):
        raise ValueError()
    refs = set()
    includes = set()
    uncertain = False
    stack = [tu.cursor]
    count = 0
    while stack:
        cursor = stack.pop()
        count += 1
        if count > 200000:
            raise ValueError()
        loc = cursor.location
        own = loc.file and loc.file.name == SOURCE
        if cursor != tu.cursor and not own:
            continue
        if own:
            if cursor.kind == cindex.CursorKind.INCLUSION_DIRECTIVE:
                includes.add((cursor.spelling, loc.line))
            ref = cursor.referenced
            call = cursor.kind == cindex.CursorKind.CALL_EXPR
            if ref and cursor.kind in (cindex.CursorKind.DECL_REF_EXPR,
                    cindex.CursorKind.MEMBER_REF_EXPR, cindex.CursorKind.TYPE_REF,
                    cindex.CursorKind.TEMPLATE_REF, cindex.CursorKind.CALL_EXPR):
                name = qualified(ref)
                if name and len(name) <= 512:
                    refs.add((name, loc.line, call))
                if call and ref.kind in (cindex.CursorKind.VAR_DECL, cindex.CursorKind.PARM_DECL):
                    uncertain = True
            elif call:
                uncertain = True
        stack.extend(cursor.get_children())
    if len(refs) > 10000 or len(includes) > 1000:
        raise ValueError()
    print(json.dumps({"references": [{"name": n, "line": l, "call": c} for n,l,c in sorted(refs)],
        "includes": [{"name": n, "line": l} for n,l in sorted(includes)], "uncertainCalls": uncertain}, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Neither paths nor compiler diagnostics are allowed in the output.
        sys.exit(1)
