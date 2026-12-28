#!/bin/bash
#===============================================================================
#  dos.sh / bt-dos-hardening.sh — 宝塔/Nginx 服务器 DoS/CC 防护加固（可逆、幂等）
#
#  适用系统：
#    Ubuntu 20.04 / 22.04 / 24.04 / 26.04   （默认使用 nftables）
#    Debian 10 / 11 / 12
#    CentOS 7 / 8                             （回退使用 iptables）
#
#  设计原则：
#    * 默认不修改 INPUT 默认策略（保持 accept，安全可逆）；STRICT=1 才切换为 drop
#    * 每步幂等，可重复执行；修改前自动备份到 /root/bt-dos-backup
#    * 永不锁死 SSH / 面板端口；异常时从云控制台 VNC 用「应急恢复」命令解除
#    * 覆盖：内核参数、文件句柄、SYN/CC/扫描限流、fail2ban、Nginx 应用层限流
#
#  用法：  sudo bash dos.sh
#===============================================================================
set -u
set -o pipefail
export LANG=C.UTF-8
export DEBIAN_FRONTEND=noninteractive

#============================ 可调参数（按需修改） ============================
STRICT=0                 # 1=INPUT 默认策略改为 drop（激进，须确认放行端口齐全）
WEB_CONN_LIMIT=50        # 单 IP 并发连接数上限（对 Web 80/443 生效）
WEB_RATE_LIMIT=15        # 单 IP 新建连接速率（个/秒，防 CC）
WEB_RATE_BURST=30        # 上述速率的突发上限
GLOBAL_NEW_RATE=100      # 单 IP 全局新建连接速率上限（防端口扫描/SYN 洪泛）
ICMP_RATE=10             # 单 IP ICMP echo 限速（个/秒，防 ping 洪泛）
F2B_BANTIME=3600         # fail2ban 默认封禁时长（秒）
F2B_SSH_BANTIME=7200     # SSH 封禁时长（秒）
#===============================================================================

log(){ printf '\033[1;32m[+]\033[0m %s\n' "$*"; }
warn(){ printf '\033[1;33m[!]\033[0m %s\n' "$*"; }
err(){ printf '\033[1;31m[-]\033[0m %s\n' "$*"; }

#------------------------------ 0. 权限 ---------------------------------------
[ "$(id -u)" = "0" ] || { err "请使用 root 执行：sudo bash dos.sh"; exit 1; }

#------------------------------ 1. 端口识别 -----------------------------------
log "识别 SSH / 面板端口"
SSH_PORT=""
# 首选 sshd -T（可解析 Include 后的最终生效配置）
if command -v sshd >/dev/null 2>&1; then
  SSH_PORT=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2; exit}')
fi
if [ -z "$SSH_PORT" ]; then
  SSH_PORT=$(cat /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null \
    | grep -iE '^[[:space:]]*Port[[:space:]]+[0-9]+' | awk '{print $2}' | head -1)
fi
[ -z "$SSH_PORT" ] && SSH_PORT=22

PANEL_PORT=""
[ -f /www/server/panel/data/port.pl ] && PANEL_PORT=$(tr -dc '0-9' < /www/server/panel/data/port.pl)

if [ -t 0 ]; then
  printf "SSH 端口(回车默认 %s): " "$SSH_PORT"; read -r IN
  case "${IN:-}" in
    ''|*[!0-9]*) : ;;
    *) SSH_PORT=$IN ;;
  esac
  if [ -z "$PANEL_PORT" ]; then
    printf "宝塔面板端口(无则回车跳过): "; read -r PANEL_PORT
  fi
fi
PANEL_PORT=$(printf '%s' "${PANEL_PORT:-}" | tr -dc '0-9')
log "SSH=${SSH_PORT}  面板=${PANEL_PORT:-未设置}"

#------------------------------ 2. 防火墙后端 ---------------------------------
TS=$(date +%F-%H%M%S)
BK_DIR=/root/bt-dos-backup
mkdir -p "$BK_DIR"

USE_NFT=0
command -v nft >/dev/null 2>&1 && USE_NFT=1

# 备份当前规则
if [ "$USE_NFT" = "1" ]; then
  nft list ruleset > "$BK_DIR/nft-${TS}.nft" 2>/dev/null || true
  log "防火墙后端：nftables（备份于 $BK_DIR/nft-${TS}.nft）"
else
  command -v iptables-save >/dev/null 2>&1 && iptables-save > "$BK_DIR/iptables-${TS}.v4" 2>/dev/null || true
  log "防火墙后端：iptables"
fi

#------------------------------ 3. 内核参数 -----------------------------------
log "写入内核参数 /etc/sysctl.d/99-bt-dos.conf"
cat > /etc/sysctl.d/99-bt-dos.conf <<'EOF'
# ===== bt-dos 抗 DoS/CC 内核参数 =====
net.core.somaxconn = 65535
net.core.netdev_max_backlog = 65535
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.core.optmem_max = 65536
net.ipv4.tcp_max_syn_backlog = 65535
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_synack_retries = 2
net.ipv4.tcp_syn_retries = 2
net.ipv4.tcp_fin_timeout = 15
net.ipv4.tcp_keepalive_time = 300
net.ipv4.tcp_keepalive_intvl = 30
net.ipv4.tcp_keepalive_probes = 5
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_max_tw_buckets = 20000
net.ipv4.tcp_max_orphans = 65536
net.ipv4.tcp_rmem = 4096 87380 6291456
net.ipv4.tcp_wmem = 4096 16384 4194304
net.ipv4.tcp_mem = 786432 1048576 1572864
net.ipv4.tcp_slow_start_after_idle = 0
net.ipv4.ip_local_port_range = 1024 65535
net.ipv4.tcp_window_scaling = 1
net.ipv4.tcp_sack = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.conf.all.accept_source_route = 0
net.ipv4.conf.default.accept_source_route = 0
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv4.conf.all.secure_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.send_redirects = 0
net.ipv4.icmp_echo_ignore_broadcasts = 1
net.ipv4.icmp_ignore_bogus_error_responses = 1
net.ipv4.conf.all.log_martians = 1
net.ipv6.conf.all.accept_redirects = 0
net.ipv6.conf.default.accept_redirects = 0
fs.file-max = 2097152
EOF
sysctl --system >/dev/null 2>&1 || sysctl -p >/dev/null 2>&1 || true

#------------------------------ 4. 文件句柄 -----------------------------------
log "提高文件句柄 / 进程数上限"
cat > /etc/security/limits.d/99-bt-dos.conf <<'EOF'
* soft nofile 65535
* hard nofile 65535
root soft nofile 65535
root hard nofile 65535
* soft nproc 65535
* hard nproc 65535
EOF
for f in /etc/systemd/system.conf /etc/systemd/user.conf; do
  [ -f "$f" ] || continue
  if grep -q '^[[:space:]]*#\?[[:space:]]*DefaultLimitNOFILE' "$f"; then
    sed -i 's/^[[:space:]]*#\?[[:space:]]*DefaultLimitNOFILE=.*/DefaultLimitNOFILE=65535/' "$f"
  else
    echo 'DefaultLimitNOFILE=65535' >> "$f"
  fi
done

#------------------------------ 5. 防火墙规则 ---------------------------------
if [ "$USE_NFT" = "1" ]; then
  log "应用 nftables 限流规则"
  mkdir -p /etc/nftables
  SRV_PORTS="$SSH_PORT"
  [ -n "$PANEL_PORT" ] && SRV_PORTS="$SRV_PORTS,$PANEL_PORT"
  POLICY=accept
  [ "$STRICT" = "1" ] && POLICY=drop

  cat > /etc/nftables/bt-dos.nft <<EOF
# bt-dos 规则（由 dos.sh 生成，$(date '+%F %T')）
table inet bt-dos {
    chain input {
        type filter hook input priority -1; policy $POLICY;

        # 回环
        iif "lo" accept

        # 已建立 / 相关连接
        ct state established,related accept

        # 丢弃无效包
        ct state invalid counter drop

        # ICMP/ICMPv6 限速（防 ping 洪泛）
        ip protocol icmp icmp type echo-request limit rate ${ICMP_RATE}/second burst $((ICMP_RATE*2)) packets accept
        ip6 nexthdr icmpv6 icmpv6 type echo-request limit rate ${ICMP_RATE}/second burst $((ICMP_RATE*2)) packets accept

        # 单 IP 全局新建连接速率上限（防端口扫描/SYN 洪泛）
        ct state new meter syn-meter { ip saddr limit rate over ${GLOBAL_NEW_RATE}/second } counter drop

        # 放行 SSH / 面板
        tcp dport { ${SRV_PORTS} } accept

        # Web(80/443)：单 IP 并发连接数上限
        tcp dport { 80, 443 } ct state new meter conn-meter { ip saddr ct count over ${WEB_CONN_LIMIT} } counter drop

        # Web(80/443)：单 IP 新建连接速率上限（防 CC）
        tcp dport { 80, 443 } ct state new meter http-rate { ip saddr limit rate over ${WEB_RATE_LIMIT}/second burst ${WEB_RATE_BURST} packets } counter drop
EOF
  if [ "$STRICT" = "1" ]; then
    cat >> /etc/nftables/bt-dos.nft <<'EOF'

        # 严格模式：其余入站流量默认丢弃
        counter drop
EOF
  fi
  cat >> /etc/nftables/bt-dos.nft <<'EOF'
    }
}
EOF

  nft delete table inet bt-dos 2>/dev/null || true
  if nft -f /etc/nftables/bt-dos.nft 2>/tmp/bt-dos-nft.err; then
    log "nftables 规则加载成功"
  else
    err "nftables 规则加载失败，详见："; sed 's/^/    /' /tmp/bt-dos-nft.err
  fi

  # 持久化：并入 /etc/nftables.conf（不添加 flush，避免影响 Docker 等其它已有规则）
  if [ ! -f /etc/nftables.conf ]; then
    { echo '#!/usr/sbin/nft -f'; echo 'include "/etc/nftables/bt-dos.nft"'; } > /etc/nftables.conf
  elif ! grep -q 'bt-dos.nft' /etc/nftables.conf; then
    echo 'include "/etc/nftables/bt-dos.nft"' >> /etc/nftables.conf
  fi
  if command -v systemctl >/dev/null 2>&1; then
    # 只 enable 不 restart，避免 flush 影响其它已有规则；下次重启自动生效
    systemctl enable nftables >/dev/null 2>&1 || true
  fi
else
  # ---- iptables 回退（CentOS 等无 nft 的系统）----
  if ! command -v iptables >/dev/null 2>&1; then
    warn "未找到 iptables，跳过防火墙规则（建议安装 iptables 或 nftables）"
  else
    log "应用 iptables 限流规则"
    # 放行规则（置于最前）
    iptables -C INPUT -i lo -j ACCEPT 2>/dev/null || iptables -I INPUT -i lo -j ACCEPT
    iptables -C INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
    iptables -C INPUT -p tcp --dport "$SSH_PORT" -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport "$SSH_PORT" -j ACCEPT
    if [ -n "$PANEL_PORT" ]; then
      iptables -C INPUT -p tcp --dport "$PANEL_PORT" -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport "$PANEL_PORT" -j ACCEPT
    fi

    # 限流规则（追加于后，避免顺序错乱）
    if iptables -m connlimit -h >/dev/null 2>&1; then
      for P in 80 443; do
        iptables -C INPUT -p tcp --dport "$P" -m connlimit --connlimit-above "$WEB_CONN_LIMIT" --connlimit-mask 32 -j REJECT 2>/dev/null || \
          iptables -A INPUT -p tcp --dport "$P" -m connlimit --connlimit-above "$WEB_CONN_LIMIT" --connlimit-mask 32 -j REJECT
      done
    else
      warn "iptables 缺 connlimit 模块，跳过并发连接限制"
    fi
    if iptables -m hashlimit -h >/dev/null 2>&1; then
      for P in 80 443; do
        iptables -C INPUT -p tcp --dport "$P" -m state --state NEW -m hashlimit \
          --hashlimit-name "web$P" --hashlimit-above "${WEB_RATE_LIMIT}/sec" --hashlimit-burst "$WEB_RATE_BURST" -j DROP 2>/dev/null || \
          iptables -A INPUT -p tcp --dport "$P" -m state --state NEW -m hashlimit \
          --hashlimit-name "web$P" --hashlimit-above "${WEB_RATE_LIMIT}/sec" --hashlimit-burst "$WEB_RATE_BURST" -j DROP
      done
    else
      warn "iptables 缺 hashlimit 模块，跳过新建连接速率限制"
    fi

    # 持久化
    if command -v netfilter-persistent >/dev/null 2>&1; then
      netfilter-persistent save >/dev/null 2>&1 || true
    elif command -v iptables-save >/dev/null 2>&1; then
      mkdir -p /etc/iptables
      iptables-save > /etc/iptables/rules.v4
    fi
  fi
fi

#------------------------------ 6. fail2ban ----------------------------------
log "安装 / 配置 fail2ban"
if command -v apt-get >/dev/null 2>&1; then
  apt-get update -qq >/dev/null 2>&1 || true
  apt-get install -y -qq fail2ban >/dev/null 2>&1 || {
    # 常见失败：未启用 universe 源（fail2ban 在此源），尝试启用后重装
    apt-get install -y -qq software-properties-common >/dev/null 2>&1 || true
    add-apt-repository -y universe >/dev/null 2>&1 || true
    apt-get update -qq >/dev/null 2>&1 || true
    apt-get install -y -qq fail2ban >/dev/null 2>&1 || true
  }
  # 补装 journald 后端依赖（可选，装了 systemd 后端读取更稳）
  apt-get install -y -qq python3-systemd >/dev/null 2>&1 || true
elif command -v yum >/dev/null 2>&1; then
  yum install -y -q epel-release >/dev/null 2>&1 || true
  yum install -y -q fail2ban >/dev/null 2>&1 || true
fi

# 避免把自己锁在门外：忽略本机回环 + 当前 SSH 客户端 IP
CLIENT_IP=$(printf '%s' "${SSH_CLIENT:-}" | awk '{print $1}')
IGNOREIP="127.0.0.1/8 ::1"
[ -n "$CLIENT_IP" ] && IGNOREIP="$IGNOREIP $CLIENT_IP"

# sshd 后端：auto（优先 systemd，缺失时自动回退文件日志，兼容性最好）
SSHD_LOGPATH=/var/log/auth.log
if command -v apt-get >/dev/null 2>&1; then
  SSHD_LOGPATH=/var/log/auth.log
else
  SSHD_LOGPATH=/var/log/secure
fi

NGINX_JAILS=""
if [ -d /www/wwwlogs ]; then
  NGINX_JAILS=$(cat <<'EOF'
[nginx-http-auth]
enabled = true
port = http,https
filter = nginx-http-auth
logpath = /www/wwwlogs/*.log
maxretry = 5
bantime = 3600

[nginx-limit-req]
enabled = true
port = http,https
filter = nginx-limit-req
logpath = /www/wwwlogs/*.log
maxretry = 10
findtime = 60
bantime = 3600

[nginx-botsearch]
enabled = true
port = http,https
filter = nginx-botsearch
logpath = /www/wwwlogs/*.log
maxretry = 2
bantime = 86400

[nginx-badbots]
enabled = true
port = http,https
filter = nginx-badbots
logpath = /www/wwwlogs/*.log
maxretry = 2
bantime = 86400
EOF
)
fi

cat > /etc/fail2ban/jail.local <<EOF
[DEFAULT]
bantime = $F2B_BANTIME
findtime = 600
maxretry = 5
backend = auto
ignoreip = $IGNOREIP
banaction = iptables-multiport
banaction_allports = iptables-allports

[sshd]
enabled = true
port = $SSH_PORT
backend = auto
logpath = $SSHD_LOGPATH
maxretry = 5
bantime = $F2B_SSH_BANTIME
EOF
if [ -n "$NGINX_JAILS" ]; then
  printf '\n%s\n' "$NGINX_JAILS" >> /etc/fail2ban/jail.local
fi

if command -v fail2ban-client >/dev/null 2>&1; then
  if command -v systemctl >/dev/null 2>&1; then
    systemctl enable fail2ban >/dev/null 2>&1 || true
    systemctl restart fail2ban >/dev/null 2>&1 || true
  fi
else
  warn "fail2ban 未安装成功，请手动执行：apt-get install -y fail2ban"
fi

#------------------------------ 7. Nginx 应用层限流 ---------------------------
NGINX_BIN=""
for c in /www/server/nginx/sbin/nginx /usr/sbin/nginx /usr/bin/nginx; do
  [ -x "$c" ] && NGINX_BIN="$c" && break
done

if [ -n "$NGINX_BIN" ]; then
  CONF_DIR=$(dirname "$(dirname "$NGINX_BIN")")/conf
  [ -d "$CONF_DIR" ] || CONF_DIR=/etc/nginx
  NGINX_CONF="$CONF_DIR/nginx.conf"
  SNIPPET="$CONF_DIR/bt-dos-limit.conf"

  cat > "$SNIPPET" <<'EOF'
# bt-dos 应用层限流（http 上下文，定义限流区）
limit_req_zone $binary_remote_addr zone=bt_req:10m rate=10r/s;
limit_conn_zone $binary_remote_addr zone=bt_conn:10m;
EOF

  if [ -f "$NGINX_CONF" ]; then
    if grep -q 'bt-dos-limit.conf' "$NGINX_CONF"; then
      log "Nginx 限流片段已 include，跳过"
    elif grep -qE '^[[:space:]]*http([[:space:]]*\{)?[[:space:]]*$' "$NGINX_CONF"; then
      cp "$NGINX_CONF" "$BK_DIR/nginx.conf-${TS}.bak"
      # 兼容两种写法：http {（同行）与 http 换行 {（宝塔默认）
      awk -v inc="    include $SNIPPET;" '
        BEGIN { st="seek" }
        st=="seek" {
          print
          if ($0 ~ /^[[:space:]]*http([[:space:]]*\{)?[[:space:]]*$/) {
            if ($0 ~ /\{/) { print inc; st="done" }
            else { st="brace" }
          }
          next
        }
        st=="brace" {
          print
          if ($0 ~ /^[[:space:]]*\{/) { print inc; st="done" }
          next
        }
        { print }
      ' "$NGINX_CONF" > "$NGINX_CONF.tmp" && mv "$NGINX_CONF.tmp" "$NGINX_CONF"
      if "$NGINX_BIN" -t >/dev/null 2>&1; then
        "$NGINX_BIN" -s reload >/dev/null 2>&1 || true
        log "Nginx 限流区已注入并 reload"
      else
        err "Nginx 配置校验失败，已回滚"
        cp "$BK_DIR/nginx.conf-${TS}.bak" "$NGINX_CONF"
      fi
    else
      warn "未在 nginx.conf 找到 http{} 块，限流片段已生成于 $SNIPPET，请手动 include"
    fi
  else
    warn "未找到 $NGINX_CONF，限流片段已生成于 $SNIPPET，请手动 include"
  fi
fi

#------------------------------ 8. 结果汇总 -----------------------------------
echo
log "========== 完成 =========="
log "关键阈值：并发连接 ≤ ${WEB_CONN_LIMIT}，新建速率 ≤ ${WEB_RATE_LIMIT}/s（突发 ${WEB_RATE_BURST}）"
log "备份目录：${BK_DIR}"
echo

echo "==> 当前防火墙规则："
if [ "$USE_NFT" = "1" ]; then
  nft list table inet bt-dos 2>/dev/null || echo "  (无，加载失败请查看上方报错)"
else
  iptables -L INPUT -n --line-numbers 2>/dev/null | head -20
fi
echo
echo "==> fail2ban 状态："
fail2ban-client status 2>/dev/null || echo "  fail2ban 未正常启动，执行 fail2ban-client status 查看"
echo
echo "==> Nginx 层限流使用示例（在需要的 server/location 里加入）："
echo '    limit_req  zone=bt_req  burst=20 nodelay;'
echo '    limit_conn bt_conn 20;'
echo
echo "==> 应急恢复（SSH 异常时用云控制台 VNC 执行）："
[ "$USE_NFT" = "1" ] && echo "    nft delete table inet bt-dos   # 仅移除本脚本规则"
[ "$USE_NFT" != "1" ] && echo "    iptables -F                    # 清空 iptables 规则"
echo "    systemctl stop fail2ban"
