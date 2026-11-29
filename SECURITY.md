# Security policy

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions or pull requests.**

> **Security contact: to be published.** A dedicated private reporting channel for Yui is being set up and will be
> listed here before Yui launches.

Until then:

- If **GitHub private vulnerability reporting** is enabled for this repository, use it: open the repository's
  **Security** tab and select **Report a vulnerability**.
- Otherwise, open a public issue in [Yui-Community](https://github.com/nimauria/Yui-Community/issues) asking for a
  private contact. Include **no details** of the vulnerability, only that you have a security report.

Please include in your private report:

- the affected component (this SDK, an official module, the hosted Yui service, the dashboard);
- steps to reproduce, or a proof of concept;
- the impact you believe it has;
- whether you would like to be credited.

## What to expect

- We acknowledge reports as soon as we can and keep you informed while we investigate.
- We ask that you give us reasonable time to fix the problem before you disclose it publicly. We will agree a
  disclosure date with you.
- We will credit you in the release notes if you wish.

Formal response times will be published together with the security contact.

## Scope

In scope:

- this SDK (validation bypasses, template injection, unsafe helpers);
- official modules in [Yui-Modules](https://github.com/nimauria/Yui-Modules);
- the hosted Yui service and dashboard operated by Nimauria.

Please **do not** test against Discord servers or TeamSpeak servers you do not own or administer. Do not access other
people's data, degrade the service, or use social engineering. Only test what you need to demonstrate the issue.

## Supported versions

Yui is in development (0.x). Only the latest commit on the `dev` branch is supported. Fixes are not backported to
older 0.x versions.
