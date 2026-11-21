# Auth module

Owns Principal types and the existing TA authentication middleware. The token
resolver is still injected (PA2 demo/test behavior). Real login, session issuance,
password verification and expiry handling are not implemented yet. Authorization
must use server-resolved roles/classes, not user-editable request fields.
