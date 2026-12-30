---
company: Fortinet FortiGate customers
sector: Multiple / Cross-sector
actor: Belsen Group
date: 2025-01-14
type: dataleak
---

## Description

On 14 January 2025 a threat actor calling itself the Belsen Group published, for free, a 1.6 GB dataset containing configuration files, IP addresses and VPN credentials for more than 15,000 FortiGate firewalls worldwide. The dump included per-device `configuration.conf` files and `vpn-passwords.txt`, some with plaintext passwords, along with private keys and firewall rules.

The Version2 and Ingeniøren links previously cited for Danish organizations now display coverage of a separate FortiBleed campaign in June 2026; they do not substantiate which organizations appeared in the 2025 Belsen Group dump. The currently available sources below do not verify Maersk-specific inclusion, so this record does not assert that Maersk's systems were compromised in January 2025.

Fortinet assessed that the data came from earlier incidents, not a new 2025 compromise. It considered the configuration files highly likely to have come from exploitation of **CVE-2022-40684** in 2022, while finding similarities between the password files and data disclosed in connection with **CVE-2018-13379**. The precise provenance of every file is not independently established. The available references do not establish which Danish organisations, if any, were included.

Included here as the collection's clearest example of an exposure whose blast radius is set by credential hygiene after patching, not by the patch itself.

## Timeline

- Before 2025: The published data originated in earlier incidents, according to Fortinet
- 2025-01-14: Belsen Group publishes configs and VPN credentials for 15,000+ FortiGate devices

## References

- [Help Net Security — Configuration files for 15,000 Fortinet firewalls leaked](https://www.helpnetsecurity.com/2025/01/16/leaked-fortinet-fortigate-configs-vpn-credentials-ip-list/)
- [Infosecurity Magazine — New Hacking Group Leaks Configuration of 15,000 Fortinet Firewalls](https://www.infosecurity-magazine.com/news/hacking-group-leaks-config-15k/)
- [Fortinet — Analysis of Threat Actor Data Posting](https://www.fortinet.com/blog/psirt-blogs/analysis-of-threat-actor-data-posting)
