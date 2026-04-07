# Network Security Notes

Personal study notes for network security concepts and certifications.
Related: [[Programming Concepts]] | [[Getting Started]]

#cybersecurity #networking #study-notes

---

## OSI Model

| Layer | Name | Protocols |
|-------|------|-----------|
| 7 | Application | HTTP, HTTPS, FTP, DNS, SMTP |
| 6 | Presentation | TLS/SSL, JPEG, ASCII |
| 5 | Session | NetBIOS, RPC |
| 4 | Transport | TCP, UDP |
| 3 | Network | IP, ICMP, OSPF |
| 2 | Data Link | Ethernet, Wi-Fi (802.11) |
| 1 | Physical | Cables, signals |

> Mnemonic: **"All People Seem To Need Data Processing"**

---

## Common Attack Types

### Reconnaissance
- **Passive** — OSINT, DNS lookups, WHOIS
- **Active** — port scanning (Nmap), OS fingerprinting

### Network Attacks
- **MITM (Man-in-the-Middle)** — ARP poisoning, SSL stripping
- **DoS / DDoS** — SYN flood, UDP flood, amplification attacks
- **Sniffing** — Wireshark, passive capture on promiscuous mode

### Application Layer
- **SQL Injection** — `' OR '1'='1`
- **XSS (Cross-Site Scripting)** — reflected vs. stored
- **Buffer Overflow** — stack smashing, heap spray

---

## Encryption Fundamentals

### Symmetric Encryption
Fast, same key for encrypt/decrypt.

```
AES-128 / AES-256 (preferred)
3DES (legacy, avoid)
ChaCha20 (modern alternative)
```

### Asymmetric Encryption
Key pair: public key encrypts, private key decrypts.

```
RSA-2048 / RSA-4096
ECC (Elliptic Curve) — smaller keys, faster
Diffie-Hellman key exchange
```

### Hash Functions

```bash
# SHA-256 example
echo -n "password" | sha256sum
# Output: 5e884898da28047151d0e56f8dc6292773603d0d6aabbdd...

# Never use MD5 or SHA-1 for security purposes
```

---

## Common Ports

```
21   FTP
22   SSH
23   Telnet (insecure!)
25   SMTP
53   DNS
80   HTTP
443  HTTPS
3306 MySQL
3389 RDP
8080 HTTP alternate
```

---

## Firewall Rules (iptables example)

```bash
# Drop all incoming by default
iptables -P INPUT DROP

# Allow established connections
iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT

# Allow SSH
iptables -A INPUT -p tcp --dport 22 -j ACCEPT

# Allow HTTPS
iptables -A INPUT -p tcp --dport 443 -j ACCEPT

# Log dropped packets
iptables -A INPUT -j LOG --log-prefix "DROPPED: "
```

---

## Security Checklist

- [ ] Enable firewall on all interfaces
- [ ] Disable unused services and ports
- [ ] Use key-based SSH authentication
- [ ] Enable full-disk encryption
- [ ] Keep packages updated (`apt upgrade -y`)
- [ ] Review /var/log/auth.log for intrusion attempts
- [ ] Use fail2ban for brute-force protection

---

## Useful Commands

```bash
# Network scanning
nmap -sV -O 192.168.1.0/24

# Check open ports
ss -tulnp

# Monitor connections
netstat -an | grep ESTABLISHED

# Check listening services
lsof -i -P -n | grep LISTEN

# DNS lookup
dig +short google.com

# Trace route
traceroute 8.8.8.8
```

---

*See also: [[Programming Concepts]] for C++ security tools*
