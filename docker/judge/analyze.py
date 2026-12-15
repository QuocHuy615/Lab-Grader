"""Trusted bounded AST extraction. Input/output are data, never executable code."""
import json
import re
import sys
from ctypes import c_uint
from clang import cindex

SOURCE = "/work/submission.cpp"

inline_namespace = cindex.conf.lib.clang_Cursor_isInlineNamespace
inline_namespace.argtypes = [cindex.Cursor]
inline_namespace.restype = c_uint


def qualified(cursor):
    parts = []
    while cursor and cursor.kind != cindex.CursorKind.TRANSLATION_UNIT:
        if cursor.spelling and not (
                cursor.kind == cindex.CursorKind.NAMESPACE and inline_namespace(cursor)):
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
            keyword = {
                cindex.CursorKind.FOR_STMT: "for",
                cindex.CursorKind.CXX_FOR_RANGE_STMT: "for",
                cindex.CursorKind.WHILE_STMT: "while",
                cindex.CursorKind.DO_STMT: "do",
                cindex.CursorKind.GOTO_STMT: "goto",
            }.get(cursor.kind)
            if keyword:
                refs.add((keyword, loc.line, False))
            if cursor.kind == cindex.CursorKind.INCLUSION_DIRECTIVE:
                includes.add((cursor.spelling, loc.line))
            # Typedefs such as std::string retain their alias spelling in
            # TYPE_REF. Also record the canonical type declaration at this
            # source location so a ban on the underlying class cannot be
            # bypassed by a typedef or using alias.
            declaration = (cursor.type.get_canonical().get_declaration()
                if cursor.type.kind != cindex.TypeKind.INVALID else None)
            if declaration and declaration.kind in (cindex.CursorKind.CLASS_DECL,
                    cindex.CursorKind.STRUCT_DECL, cindex.CursorKind.ENUM_DECL,
                    cindex.CursorKind.CLASS_TEMPLATE):
                name = qualified(declaration)
                if name and len(name) <= 512:
                    refs.add((name, loc.line, False))
            ref = cursor.referenced
            call = cursor.kind == cindex.CursorKind.CALL_EXPR
            if ref and cursor.kind in (
                cindex.CursorKind.DECL_REF_EXPR,
                cindex.CursorKind.MEMBER_REF_EXPR,
                cindex.CursorKind.TYPE_REF,
                cindex.CursorKind.TEMPLATE_REF,
                cindex.CursorKind.CALL_EXPR,
            ):
                name = qualified(ref)
                if name and len(name) <= 512:
                    refs.add((name, loc.line, call))
                if call and ref.kind in (
                    cindex.CursorKind.VAR_DECL,
                    cindex.CursorKind.PARM_DECL,
                ):
                    uncertain = True
            elif call:
                uncertain = True
        stack.extend(cursor.get_children())
    if len(refs) > 10000 or len(includes) > 1000:
        raise ValueError()

    print(
        json.dumps(
            {
                "references": [
                    {"name": n, "line": l, "call": c} for n, l, c in sorted(refs)
                ],
                "includes": [
                    {"name": n, "line": l} for n, l in sorted(includes)
                ],
                "uncertainCalls": uncertain,
            },
            separators=(",", ":"),
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Neither paths nor compiler diagnostics are allowed in the output.
        sys.exit(1)
