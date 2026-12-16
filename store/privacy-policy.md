# PWC Bridge privacy policy

Effective: <date of publication>

PWC Bridge is a browser extension that lets websites use the Bitcoin wallets you pair with it. This policy explains what data it handles.

## What the extension does not do

- It does not collect, sell or share data about you.
- It contains no analytics, advertising or tracking.
- It sends nothing to its developers, and it uses no server of theirs.

## Data stored on your device

In the extension's own storage on your device (IndexedDB), the extension keeps:

- the key that encrypts its messages to your wallet, and the state of each pairing;
- the name and identifier of each paired wallet;
- which open web pages use which wallet session.

When you unpair a wallet, its key and pairing state are deleted. Removing the extension deletes all of it. Websites cannot read any of it.

## Data sent to your wallet

When a website asks your wallet for something, the extension passes the request to your wallet, together with the website's address as your browser reports it. For example, a website might ask for a list of accounts, an address, a balance, or a transaction or message to sign. The wallet's answer goes back to that website only.

These messages travel through relays: your wallet's relay on this computer, or the public relays you set when pairing. The pairing form suggests `wss://relay.bitcoinpurity.org`, and you can change it. Messages are encrypted end to end between the extension and your wallet, so relays cannot read them. A relay can see that encrypted messages pass, when, and from which network address. Relays are run by their operators, under their own terms.

## Websites

A website learns only what your wallet sends it after you approve, and a new identifier for each wallet on every page load. Each website asks your wallet for its own permissions.

## Changes

Changes to this policy are published at this address, with a new effective date.

## Contact

<contact address>
