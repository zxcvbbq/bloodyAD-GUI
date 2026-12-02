# BloodyAD: CRTO study guide

BloodyAD is primarily an LDAP client for Active Directory. For CRTO prep, the key skill is telling **what the directory shows**, **what an access right permits**, and **what a separate protocol or system would have to do**. An LDAP attribute, a Kerberos ticket, and access to an application are three different kinds of evidence.

This guide covers the command families in the local checkout, runnable read-only examples, and paper scenarios across ACLs, delegation, certificates, trusts, GPOs, DNS, and service identities. It does not include remediation, procedures for exploiting those paths, or credential-extraction commands. All examples are fictional; this is not a statement about official exam coverage.

## 1. Set up and check the connection

The syntax below is based on the local `bloodyAD` checkout, version **2.5.7**, revision `c295098`. The examples use **Bash on Linux**, an isolated AD lab, and a normal domain account named `audit-reader`. Use your own lab account and keep the examples in the same Bash session. The Linux client does not need to be domain-joined; it needs working lab DNS, access to the KDC and LDAPS listener, and a synchronized clock.

| Lab value | Example |
|---|---|
| Domain | `corp.example` |
| Domain controller | `dc01.corp.example` |
| Domain distinguished name (DN) | `DC=corp,DC=example` |
| Audit identity | `audit-reader` |

From the directory containing the local `bloodyAD` checkout, with Python and `pipx` already installed:

```bash
pipx install ./bloodyAD
bloodyAD --help
bloodyAD --host dc01.corp.example get object --help
```

If `bloodyAD` isn't on `PATH`, run `pipx ensurepath` and start a new login shell (`exec bash -l`, or a new terminal so profile changes load). `--help` doesn't connect to the DC. Connection options go **before** `get`; query options go **after** the subcommand. A Bash array lets you reuse just the connection options:

```bash
DC=dc01.corp.example
Domain=corp.example
Base='DC=corp,DC=example'
Conn=(-d "$Domain" -u audit-reader -s -k --host "$DC")

kinit audit-reader
klist
getent hosts "$DC"
timeout 5 bash -c 'exec 3<>/dev/tcp/dc01.corp.example/636'
bloodyAD "${Conn[@]}" get object audit-reader --attr 'sAMAccountName,objectSid,distinguishedName'
```

Here `-s` requests LDAPS and `-k` selects Kerberos. `kinit` obtains a TGT for `audit-reader`; the ticket cache is the credential, so the later command needs no `-p`. On Linux, omitting `-p` without a usable ticket cache fails instead of falling back to integrated sign-in. The `-u` value is only the Kerberos principal name. Keep the real DC FQDN as `--host` for Kerberos; `--dc-ip` is a separate connection override, not a replacement for the name. The name must be in lab DNS (or a lab-only `/etc/hosts` entry, not an internet search suffix), because Kerberos authenticates the service by its SPN, not by the IP. `getent` tests name resolution and the `/dev/tcp` test only checks TCP reachability; neither validates the LDAPS certificate or completes an LDAP bind. The system clock also needs to be synchronized with the KDC for Kerberos.

Do not pass passwords with `-p` when a ticket cache avoids it, and do not work around LDAP policy by disabling signing or channel binding. This client's DEBUG output includes a connection URL; don't share it unreviewed. Confirm the LDAPS listener presents a trusted certificate for the DC hostname before relying on the connection.

Do not put passwords on the command line or work around LDAP policy by disabling signing or channel binding. The checked-out client logs a connection URL at DEBUG, so don't share verbose output unreviewed; it may contain authentication material if explicit credentials were used. Confirm the LDAPS listener presents a trusted certificate for the DC hostname before relying on the connection.

## 2. Learn three read commands

| Command | Question it answers | What it doesn't prove |
|---|---|---|
| `get object` | What attributes or security descriptor does this known object have? | An ACE on the object doesn't by itself establish effective access for a specific user. |
| `get membership` | Which groups does AD report for this principal? | A result omitting a cross-domain group is not necessarily exhaustive. |
| `get search` | Which objects under this DN match the LDAP filter? | No returned rows doesn't prove an object doesn't exist or that an attribute is unset everywhere. |

AD stores objects in a hierarchy. A **DN** is the full LDAP location, such as `CN=App-Deploy,OU=Groups,DC=corp,DC=example`. A **SID** identifies a security principal; use it to tell similarly named principals apart. An **organizational unit** (OU) is a container where AD administrators often delegate permissions. A **security descriptor** records ownership and permissions. Its **DACL** is a list of allow or deny access control entries (ACEs). Each ACE identifies a trustee, right, and scope; scope can restrict an ACE to an attribute, an object class, or descendants. `--resolve-sd` formats SIDs and GUIDs when resolvable. It doesn't calculate a user's effective permissions. Do not mix it with `--raw`, which skips rendering.

Start with `get object` if you know the DN. Use `get search --base` for an approved OU, not a domain-wide search when a subtree will do. Pass a comma-separated attribute list without spaces and quote LDAP filters:

```bash
bloodyAD "${Conn[@]}" get search --base "OU=Groups,$Base" \
  --filter '(&(objectClass=group)(sAMAccountName=App-Deploy))' \
  --attr 'distinguishedName,sAMAccountName,objectSid,groupType'
```

The backslash continues a line and must be the last character. Keep `$Base` inside double quotes so it expands, and keep the LDAP filter in single quotes. Unquoted parentheses can start a subshell in Bash. In this checkout, an empty search can raise a no-result error. Check scope, spelling, the bind's visibility, and the DC used before recording a negative finding.

## 3. Situation A: A support group can change a deployment group's membership

**Question:** Is access to the deployment group governed by the deployment team's approval process, or did a support delegation give another group control over it?

```text
casey.helpdesk  --member of-->  Helpdesk-L1
Helpdesk-L1    --ACE: write member on-->  App-Deploy
App-Deploy     --approved application access-->  Release system
```

The arrows aren't all the same. The first is a **membership fact**; the second is a **delegated capability**, not evidence that anyone used it; the third is an **application authorization** that LDAP alone cannot prove.

```bash
# Show directly linked groups for Casey, then security-group expansion.
bloodyAD "${Conn[@]}" get membership casey.helpdesk --no-recurse
bloodyAD "${Conn[@]}" get membership casey.helpdesk

# Identify the deployment group and read its DACL.
Deploy="CN=App-Deploy,OU=Groups,$Base"
bloodyAD "${Conn[@]}" get object "$Deploy" --attr 'sAMAccountName,objectSid,groupType'
bloodyAD "${Conn[@]}" get object "$Deploy" --attr 'nTSecurityDescriptor' --resolve-sd
```

**Illustrative evidence:** `Helpdesk-L1` appears in Casey's group output. The deployment group's descriptor has an allow ACE for the SID of `Helpdesk-L1` with `WriteProperty` scoped to the `member` attribute. Compare SIDs, check for applicable denies or narrower constraints, and see whether that ACE is explicit or inherited. An ACE for some other writable property, or the validated self-membership right, is not evidence of unrestricted membership writes. Confirm with the application owner that the release system actually consumes `App-Deploy` and what it grants.

**Exam drill:** The group now appears in Casey's recursive output but not `--no-recurse`. Is that contradictory? No: it can be a nested security-group relationship. Check each direct membership link separately. An existing logon token is a separate source of evidence from current LDAP membership.

## 4. Situation B: A broad helpdesk rule reaches service accounts

**Question:** Does a delegation intended for employee accounts also apply to service identities?

```text
Helpdesk-Tier1  --Reset Password delegation-->  Managed OU
Managed OU      --ACE inherited by-->          svc-build
svc-build       --documented service access-->  Build pipeline
```

```bash
Managed="OU=Managed,$Base"
Service="CN=svc-build,OU=Service Accounts,$Managed"

bloodyAD "${Conn[@]}" get object "$Managed" --attr 'nTSecurityDescriptor' --resolve-sd
bloodyAD "${Conn[@]}" get object "$Service" --attr 'sAMAccountName,objectClass,objectSid'
bloodyAD "${Conn[@]}" get object "$Service" --attr 'nTSecurityDescriptor' --resolve-sd
```

**Illustrative evidence:** An ACE on `Managed` grants the `Reset Password` extended right to `Helpdesk-Tier1` on descendant user objects. A corresponding inherited ACE appears on `svc-build`, a regular user-based service account. Verify both ends. An ACE on the OU alone does not prove that a specific child received it. In particular, an inheritance-only ACE doesn't apply to the object carrying it, a protected child DACL can block inheritance, and the inherited object type can restrict which classes receive the ACE. The password reset extended right is distinct from the right to change one's own password.

**Exam drill:** The ACE exists at `Managed` but the service account has a protected DACL and no matching explicit ACE. The displayed parent rule doesn't establish the path to `svc-build`. Inspect the child's DACL and consider other applicable ACEs before making any claim about effective access.

## 5. Situation C: A service account with an SPN has no clear owner

**Question:** Which conventional service accounts in the approved service-account OU need an ownership or configuration review?

An SPN is a Kerberos service identity. Its presence alone is not a vulnerability; many legitimate services require one. This query reads LDAP metadata. It doesn't request tickets for any listed service or collect credentials.

```bash
bloodyAD "${Conn[@]}" get search --base "OU=Service Accounts,OU=Managed,$Base" \
  --filter '(&(objectCategory=person)(objectClass=user)(servicePrincipalName=*))' \
  --attr 'distinguishedName,sAMAccountName,servicePrincipalName,description'
```

**Triage:** Compare each returned account with the service inventory. Confirm the owner, the workload, whether the SPNs are still needed, and the account's documented permissions and credential rotation process. Treat `description` as a hint, not an authoritative owner record. This filter is not a complete inventory of computers or managed service accounts. If `svc-build` belongs to an active workload, don't remove its SPN just because the record has an old description. Confirm dependencies and consider a group managed service account (gMSA) where the workload supports one.

## 6. Read permission paths without overclaiming

| What you see | What to check next |
|---|---|
| `GenericAll` on an object | Confirm trustee, target class, ACE scope, and effective rights. The presence of a broad allow isn't proof of control over another object. |
| `WriteDacl` / `WRITE_DACL` | This concerns changing the target's DACL. Compare to the object's approved delegation baseline; it's not a membership edge. |
| `WriteOwner` / `WRITE_OWNER` | This concerns ownership changes. Check owner, object-specific protections, and other applicable ACEs separately. |
| `WriteProperty` / `WRITE_PROP` | Identify the property or property set. A write on `description` and a write on a group's `member` are materially different. |
| `WRITE_VALIDATED` | Check the validated operation and allowed values. For example, self-membership and unrestricted membership editing are different. |
| `ExtendedRight` / `CONTROL_ACCESS` | Resolve the specific right by name or GUID. Different extended rights have very different consequences. |
| `CREATE_CHILD` | Determine which child class the ACE covers. A container permission isn't a write on an existing child. |
| Name resolution returns a SID or GUID | Preserve the identifier and check it against the intended domain or schema. Don't discard it or resolve it by guessing. |

`get membership --no-recurse` reads `memberOf`; it doesn't include the primary group through that attribute. Without the flag, this version uses `tokenGroups` and resolves returned SIDs against the connected domain. Check direct links separately when reconstructing a nested path, and don't assume the output covers every group in a trust or matches a particular process's existing logon token. Likewise, a very large group's `member` attribute may be range-limited. Use an AD-aware corroboration method when those gaps matter.

If you already have an approved BloodHound export, treat each edge as a lead. Read the **target object's** descriptor, verify the trustee's membership link separately, and compare the export timestamp to live observations. A graph can join old memberships, inherited rights, and current objects; a path in the graph isn't evidence that its full chain is current or was used.

## 7. The complete native `get` command family

| Command | What it reads | Important limit |
|---|---|---|
| `object` | Attributes for one object | Request only the attributes you need; some AD attributes contain secrets. |
| `search` | LDAP filter results under a base DN | Subtree scope; a missing field can reflect visibility or unset data. |
| `children` | DNs beneath an object | Use `--direct` for one level and `--otype` for a class. `useronly` excludes computers, unlike the broad `user` class. |
| `membership` | Direct links or token-oriented security-group expansion | Primary groups, cross-domain groups, and token freshness need separate consideration. |
| `trusts` | Trust directions from the connected DC's domain | Authentication direction is not authorization to a resource. |
| `dnsDump` | AD-integrated DNS data viewable by the reader | Not live reachability or a complete inventory of all DNS servers. |
| `writable` | AD-computed effective-attribute, security-descriptor, and child-class information for the bound identity | Not arbitrary-user simulation; not all extended rights or every server-side constraint are reflected. |
| `bloodhound` | Basic BloodHound CE collection in a local ZIP | The checkout describes it as incomplete, including for AD CS and other complex nodes. |

Examples for inventorying your own fictional lab:

```bash
bloodyAD "${Conn[@]}" get children --target "OU=Managed,$Base" --otype organizationalUnit --direct
bloodyAD "${Conn[@]}" get dnsDump --zone corp.example --no-detail
bloodyAD "${Conn[@]}" get trusts
bloodyAD "${Conn[@]}" get object "$Base" --attr 'msDS-Behavior-Version,ms-DS-MachineAccountQuota,minPwdLength'
```

In `get trusts`, `A->B` means **A's identities can authenticate to B** according to the tool's notation, subject to applicable policy. `A-<B` is the reverse and `A-<>B` is bidirectional. Do not read this as “A is an administrator in B.” `--transitive` on supporting commands can make connections beyond the starting domain; skip it unless your scope includes those domains. `dnsDump --zone` filters reported zone data but is not a guarantee that the client sends queries only to one zone DN. The domain object's behavior version reflects the **domain** functional level, not every DC's OS/build or the forest functional level. `minPwdLength` on the domain is the default policy, not necessarily the policy that applies to a named account. Machine-account quota is not a per-OU delegation or evidence that any particular object was created.

`get writable` defaults to all naming contexts and can include deleted objects. `--partition`, `--otype`, and `--exclude-del` narrow the read; `--detail` expands attribute or child class names. Lab example for verifying a reader's permissions against a baseline:

```bash
bloodyAD "${Conn[@]}" get writable --partition DOMAIN --otype group --right WRITE --detail --exclude-del
```

`--bh` on `writable` and the separate `bloodhound` collector both write local output; the first exports information around the writable-object results, the second is a general basic collector. Neither replaces checking a known object's descriptor. To inspect lightweight query output in JSON, put `--json` before `get`:

```bash
bloodyAD --json "${Conn[@]}" get object "$Deploy" --attr 'sAMAccountName,objectSid'
```

## 8. Feature inventory: what changes, and what doesn't

These are **feature descriptions**, not instructions for running the write commands. The count covers native checked-out functions; `msldap` is a separate dependency-driven surface.

| Feature label(s) | State touched, or boundary to remember |
|---|---|
| `add user`, `add computer` | Create distinct AD principals. A computer account is an AD identity, not a running endpoint or proof that a host joined the domain. |
| `add/remove groupMember` | Change a link on the group's `member` attribute. Nested relationships and already-issued tokens are separate. |
| `add/remove genericAll`, `set owner` | Edit DACL or ownership, respectively. Owner, trustee, and current bind identity need not be the same. Inheritable ACEs may affect descendants. |
| `add/remove dcsync` | Edit the domain object's DACL. The command label does not mean the tool carried out a replication request. In this checkout, the helper manipulates a control-access ACE; inspect what the ACE actually covers rather than inferring scope from the label. |
| `add/remove rbcd` | Edit a delegation policy on the resource side. Writing or reading policy is distinct from KDC ticket issuance or service acceptance. |
| `add gmsaGroup` | Edits the gMSA's retrieval authorization descriptor, then attempts a credential read. Despite its name it isn't ordinary security-group membership, and output can contain a secret. |
| `add/remove shadowCredentials` | Add or remove key credential material on an account. Addition can also trigger Kerberos operations and produce credential artifacts; removal can affect legitimate key-based sign-in. |
| `add badSuccessor` | Version-sensitive dMSA operations that can modify more than one object and produce credential artifacts; not a read-only patch checker. |
| `add/remove dnsRecord` | Change a record stored in an AD-integrated zone. The zone/partition, the active resolver, and cache visibility are separate questions. |
| `add/remove uac` | Change flags in `userAccountControl`. Some states are computed or further restricted by the server. Here UAC is **user account control**, not Windows desktop elevation prompts. |
| `set object` | Generic attribute replacement. Omitting values is not a preview; it can clear the attribute. The checkout's backup flag prints restore text; it is not a transaction or guaranteed rollback. |
| `set password` | Attempts a password change or reset, depending on whether the old password is supplied. The server enforces distinct authorization checks. |
| `set restore`, `remove object` | Restore or delete directory state. A restored object may not have every attribute or relationship it had before deletion. |
| `msldap` | Reflects non-interactive methods from the installed `badldap` console. This includes read, write, and credential-related functions; the set can change with the dependency version. Its methods can print directly instead of returning JSON-shaped results. |

From Linux, the practical authentication modes are an explicit NTLM password or NT hash, Kerberos from a ticket cache/key file/password/key, and certificate-backed TLS or Kerberos. These prove identity to the DC in different ways; none substitutes for directory authorization. The Windows SSPI paths in the source only apply when the client runs on Windows. A Kerberos ticket cache is the least exposed option; avoid putting passwords in shell history, and do not paste them into shared notes. In this checkout, `--gc` and `-s` are not a reliable way to request **secure** GC together: the configuration code checks GC first. Use the single `-s` LDAPS setup above for the examples. Some wiki examples show older flags (for example `--forest` on DNS record changes); prefer the checked-out parser for syntax on this version.

## 9. CRTO paper scenarios: identify the missing evidence

Use the [AD Attack Architecture Map](https://kypvas.github.io/ad_attack_architecture/) as a topic index. The useful question for each scenario is: **what does this observation prove, and what does it leave open?**

| Scenario | Directory clue | What doesn't follow from it |
|---|---|---|
| Group rights | `member` link, nested group, or scoped membership ACE | An ACE isn't membership; membership isn't proof of access to a service. |
| Ownership and DACLs | Owner SID, `WRITE_DACL`, or `WRITE_OWNER` on the target | These are different rights. Ownership semantics can have exceptions, and a right on a parent doesn't imply the same right on every child. |
| Delegation | `msDS-AllowedToDelegateTo` is a classic constrained-delegation clue; `msDS-AllowedToActOnBehalfOfOtherIdentity` is a resource-side policy descriptor | Neither proves the KDC issued a usable ticket, that an account is delegable, or that a service accepted a ticket. Unconstrained delegation is a separate configuration. |
| Key trust | `msDS-KeyCredentialLink` is present | Normal passwordless provisioning can populate it. Presence alone does not identify an unauthorized key or prove authentication with it. |
| gMSA | `msDS-GroupMSAMembership` describes retrieval authorization | A descriptor is not the managed password. Do not confuse a gMSA with a dMSA or with a user-based service account. |
| dMSA | Delegated managed service account object and migration links | Directory schema support, DC patch state, and Kerberos behavior are distinct. A migration link doesn't prove the controller is vulnerable. |
| Kerberos service identity | SPN or pre-authentication settings on an account | A service identity setting is not a credential, nor does it prove that any ticket was requested or that a password is weak. |
| Domain replication | Replication-related control-access ACEs on a naming context | An ACE isn't a replication event; look at which rights apply to which principal at that scope. |
| AD CS | Template object, enrollment authorization, template configuration | A template alone doesn't establish that a CA publishes it, that a certificate was issued, or that account mapping will succeed. Look at CA policy and DC mapping separately. |
| GPO | `gPLink` on an OU and a GPO object in AD | A link is not execution. GPO directory metadata, the SYSVOL files, scope and filters, and endpoint policy application are separate checks. |
| Trusts | Trust partner, direction, and attributes on the observed side | A reachable trust doesn't grant resource access. SID filtering, selective authentication, group scope, and resource ACLs can matter. |
| AD-integrated DNS | Directory-backed zone and record data | A stored record isn't necessarily the answer a given client sees. Check the approved resolver's view and caching separately. |
| Deleted objects | `isDeleted` and last-known location where readable | A deleted object is not a live identity or active member of a group. Visibility depends on permissions and lifecycle state. |
| LAPS metadata | A password-expiry timestamp on a managed computer | Expiry metadata is not the password and doesn't prove who retrieved anything. |
| Lateral movement, relay, DPAPI, endpoint credentials, and hybrid identity | Some dependencies or objects may be visible in AD | BloodyAD isn't a general-purpose host execution, relay, endpoint forensics, or Entra ID client. LDAP evidence doesn't prove those separate systems were accessed. |

**Worked example:** A screenshot shows `ci-agent$` in a resolved delegation descriptor for `build01$`. That gives you a trustee and a resource-side policy on a named object. Record the observed DC and time. It doesn't establish that `ci-agent$` authenticated, that a ticket was minted, or that a session on `build01` occurred. If the screenshot instead showed `msDS-AllowedToDelegateTo` on `ci-agent$`, that would be a different delegation model and a different object to inspect.

**Another example:** An OU links to `Build-Settings` and the `Deployment Ops` group can write the GPO's *description*. That isn't evidence that the group controls the linked policy, the SYSVOL files, or the OU link. The scope of the property ACE matters more than the label “writable GPO.”

To compare these concepts with known fixtures in your own lab, inspect one object at a time:

```bash
# Resource-side delegation policy, not the computer's own DACL.
bloodyAD "${Conn[@]}" get object 'build01$' --attr 'msDS-AllowedToActOnBehalfOfOtherIdentity' --resolve-sd

# Managed-service-account retrieval policy, not its password.
bloodyAD "${Conn[@]}" get object 'gmsa-build$' --attr 'msDS-GroupMSAMembership' --resolve-sd

# GPO links on the OU, not the linked policies' contents.
bloodyAD "${Conn[@]}" get object "OU=Managed,$Base" --attr 'gPLink,gPOptions'
```

Keep `$`-suffixed names in single quotes. In Bash, a bare `build01$` is a variable reference that expands to an empty string, and an unquoted `$` at the end of a word would alter the name you send. Single quotes do not expand `$Base`, so use double quotes for DNs containing shell variables. For either embedded descriptor, a returned trustee is an entry in that attribute's policy, not automatically a trustee on the object's main `nTSecurityDescriptor`. If an attribute isn't returned, distinguish “unset” from “not visible to this reader.”

## 10. Troubleshooting

| Symptom | What to check |
|---|---|
| `bloodyAD: command not found` | Start a new login shell after `pipx ensurepath`; check `command -v bloodyAD`. |
| DNS works, TCP 636 fails | Confirm the approved route, firewall rules, and whether the DC actually exposes LDAPS. |
| TCP works, bind fails | Check trusted certificate/name, lab DNS, clock sync, and whether `klist` shows an unexpired TGT. Renew with `kinit` if needed; don't downgrade the authentication settings. |
| `get object` can't find a short name | Try a known DN or SID, verify the connected domain, and avoid ambiguous display names. |
| ACL output is missing or incomplete | Request `nTSecurityDescriptor` explicitly, don't combine `--resolve-sd` with `--raw`, and confirm the reader has visibility. Don't equate missing output with a clean ACL. |
| Results differ after a change | Use the same DC first for before/after; separate replication lag, cache/token staleness, and a genuinely surviving permission. |

## 11. Quick self-test

1. **A group ACE is inherited and grants `WRITE_PROP` on `description`. Does it affect `member`?** No, the named property is part of the access check.
2. **What would disprove an inherited path from an OU to a specific user?** For example, a protected child DACL with no corresponding inherited ACE, or an inherited-class condition that excludes the child. An independent explicit ACE is a separate path.
3. **A group membership change appears on one DC and not another. Why not treat the previous path as definitely gone?** Replication can lag. An older logon token may also survive after AD has converged.
4. **A bidirectional trust and a known foreign group appear on the map. What remains to check?** Whether that group's identity reaches the target scope and whether the actual resource authorizes it.
5. **Which tool output do you use if a path map labels an edge `GenericWrite` but doesn't show which property matters?** Inspect the target descriptor and its object-specific rights. Use the graph as a lead, not an access check.
6. **Does a returned dMSA object prove the environment supports the same behavior described in a technique map?** No. Schema, installed DC build/patches, and KDC behavior are separate facts.

## References and verification

- [BloodyAD wiki](https://github.com/CravateRouge/bloodyAD/wiki): [User Guide](https://github.com/CravateRouge/bloodyAD/wiki/User-Guide), [Access Control](https://github.com/CravateRouge/bloodyAD/wiki/Access-Control), [Enumeration](https://github.com/CravateRouge/bloodyAD/wiki/Enumeration), and [Authentication Methods](https://github.com/CravateRouge/bloodyAD/wiki/Authentication-Methods). Some wiki flags differ from the local checkout.
- [AD Attack Architecture Map](https://kypvas.github.io/ad_attack_architecture/): used for topic organization, not as authority on command syntax, patch applicability, or exam content.
- Local source: [CLI parser](bloodyAD/bloodyAD/main.py), [native read commands](bloodyAD/bloodyAD/cli_modules/get.py), [LDAP client](bloodyAD/bloodyAD/network/ldap.py), and [dependency wrapper](bloodyAD/bloodyAD/cli_modules/msldap.py).

Examples were checked against local source. Runtime CLI validation was not performed because `badldap` is not installed in the local Python environment. No live AD requests were made. Keep lab output private: even a read-only export can contain sensitive identities and permissions.
