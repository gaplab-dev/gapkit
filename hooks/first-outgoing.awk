# Prints the first outgoing command in the shell text on stdin, for gate-check.sh.
# With -v powershell=1 the text is PowerShell, else Bash.
#
# The scanner splits the text into words, one character at a time, and
# classify() judges each simple command. Text that does not parse is held when
# any part of it looks outgoing. POSIX awk only: it runs on the macOS awk, mawk
# and gawk.

BEGIN {
  level = 0 # an unset subscript would be "", not 0
  escape = powershell ? "`" : "\\"
  gh_groups = " browse co completion help search status version "
  gh_reads = " attestation:download attestation:trusted-root attestation:verify" \
    " alias:list auth:status auth:token cache:list codespace:list codespace:logs codespace:view" \
    " config:get config:list extension:list extension:search" \
    " gist:clone gist:list gist:view gpg-key:list issue:list issue:status issue:view" \
    " label:list org:list pr:checkout pr:checks pr:diff pr:list pr:status pr:view" \
    " project:field-list project:item-list project:list project:view" \
    " release:download release:list release:verify release:verify-asset release:view" \
    " repo:autolink:list repo:clone repo:deploy-key:list repo:gitignore repo:license" \
    " repo:list repo:set-default repo:view" \
    " ruleset:check ruleset:list ruleset:view run:download run:list run:view run:watch" \
    " secret:list ssh-key:list variable:get variable:list workflow:list workflow:view "
}

# The scanner. Each open $(, ( or backtick is a level with its own command.
function open_level(closer, in_word) {
  closes[++level] = closer
  inside_word[level] = in_word
  quote[level] = word[level] = started[level] = redirect[level] = ""
  count[level] = 0
}
function close_level() {
  end_command()
  if (inside_word[level--]) add("...")
  else end_command()
}
# Long words are cut: only their start matters, and appending to them is slow.
function add(text) {
  if (length(word[level]) < 300) word[level] = word[level] text
  started[level] = 1
}
function end_word() {
  if (!started[level]) return
  if (redirect[level] ~ /^<<-?'?$/) {
    delimiter[++heredocs] = word[level]
    tabs[heredocs] = redirect[level] ~ /-/
    literal[heredocs] = redirect[level] ~ /'/
    owner[heredocs] = level
  } else if (redirect[level] == "") words[level, ++count[level]] = word[level]
  word[level] = started[level] = redirect[level] = ""
}
function end_command(piped,  w, k) {
  end_word()
  for (k = 1; k <= count[level]; k++) w[k] = words[level, k]
  classify(w, count[level])
  # A heredoc is only text when its delimiter is quoted, a plain cat or tee reads
  # it, and the output reaches no other program, except as a quoted string.
  for (k = heredocs; k > 0 && owner[k] == level; k--) {
    data[k] = literal[k] && w[1] ~ /^(cat|tee)$/ && !piped && !feeds[level] && (!level || quote[level - 1] == "\"")
    if (data[k]) any_data = 1
    owner[k] = -1
  }
  # A block or function that holds one can be piped as a whole, also later on.
  if (any_data && w[1] ~ /^(\}|done|fi|esac)$/) in_block = 1
  if (in_block && (piped || feeds[level])) block_piped = 1
  count[level] = 0
  redirect[level] = feeds[level] = ""
}
function scan(line,  n, i, c, q, window, following) {
  n = length(line)
  for (i = 1; i <= n; i++) {
    q = quote[level]
    # Take plain characters in one go.
    window = substr(line, i, 100)
    if (!match(window, q == "" ? "[^A-Za-z0-9_.,:/=-]" : "[\\\\`\"$']")) { add(window); i += 99; continue }
    if (RSTART > 1) { add(substr(window, 1, RSTART - 1)); i += RSTART - 1 }
    c = substr(line, i, 1)
    following = substr(line, i + 1, 1)

    if (c == escape && q != "'") {
      if (i == n) return
      if (powershell || q != "\"" || index("$`\"\\", following)) { c = following; i++ }
      add(c)
    }
    else if (q == "'" || q == "$'") { if (c == "'") quote[level] = ""; else add(c) }
    else if (c == "$" && following == "(") { i++; open_level(")", 1) }
    else if (c == "`" && closes[level] == c) close_level()
    else if (c == "`") open_level(c, 1)
    else if (c == "\"") { quote[level] = q == "" ? c : ""; add("") }
    else if (q != "") add(c)
    else if (powershell && c == "@" && i == n - 1 && following ~ /["']/) {
      here_string = following "@"
      add("...")
      return
    }
    else if (c == "'") { quote[level] = !powershell && substr(line, i - 1, 1) == "$" ? "$'" : c; add("") }
    else if (c ~ /[ \t]/) end_word()
    else if (c == "#" && !started[level]) break
    else if (c ~ /[<>]/ || c following == "&>") {
      # A file descriptor, as in 2>&1, belongs to the redirect.
      if (word[level] ~ /^[0-9]+$/) word[level] = started[level] = ""
      end_word()
      match(substr(line, i, 4), /^(<<-|[<>&|]+)/)
      redirect[level] = substr(line, i, RLENGTH)
      # Marks a quoted delimiter, as in <<'EOF'.
      if (substr(line, i, 20) ~ /^<<-?[ \t]*["']/) redirect[level] = redirect[level] "'"
      i += RLENGTH - 1
      # `<<` is a shift in $((...)), and no heredoc in PowerShell.
      if (powershell || closes[level] == "))") redirect[level] = ">"
    }
    else if (c == "(") {
      if (redirect[level] != "") feeds[level] = 1
      open_level(substr(line, i - 1, 1) == "(" ? "))" : ")", powershell || started[level] || redirect[level] != "")
    }
    else if (c == ")" && closes[level] ~ /\)/) close_level()
    else if (c ~ /[;&|)]/) end_command(c == "|" && following != "|" && substr(line, i - 1, 1) != "|")
    # Braces around a single word, as in {owner} and stash@{0}, are part of it.
    else if (c == "{" && match(substr(line, i, 100), /^\{[^ \t{};&|()"'`\\]*\}/)) {
      add(substr(line, i, RLENGTH))
      i += RLENGTH - 1
    }
    else if (c == "{" && (following ~ /^[ \t]?$/ || (powershell && word[level] !~ /\$$/))) end_command()
    else if (c == "}" && powershell && !index(word[level], "{")) end_command()
    else add(c)
  }
  if (quote[level] == "") end_command()
  else add(" ")
}
# For heredoc bodies, which a shell may run, and text that does not parse: every
# piece between separators counts.
function classify_pieces(text,  n, k, piece, w, words_in_piece) {
  if (tolower(text) !~ /push|gh|send-pack/) return
  n = split(text, piece, /[;&|()`]/)
  for (k = 1; k <= n; k++) {
    words_in_piece = split(piece[k], w)
    classify(w, words_in_piece)
  }
}

function program(name) {
  name = tolower(name)
  sub(/.*[\/\\]/, "", name)
  sub(/\.exe$/, "", name)
  return name
}
function hold(w, n, i,  text) {
  for (text = w[i]; i < n && length(text) < 200; ) text = text " " w[++i]
  gsub(/[\001-\037]/, " ", text)
  # The cut can split a multibyte character, so drop the last one.
  if (length(text) > 200) {
    text = substr(text, 1, 200)
    sub(/[\300-\377][\200-\277]*$/, "", text)
  }
  print text
  exit
}
function classify(w, n,  i, j, group, verb, unknown_flag, wrapped, endpoint, method, write, fields) {
  # Skip what can stand before the program: assignments, shell keywords, and
  # wrappers with their options.
  for (i = 1; i <= n; i++) {
    if (w[i] ~ /^\$?[A-Za-z_][A-Za-z0-9_:]*=/) continue
    if (w[i] ~ /^\$[A-Za-z_]/ && w[i + 1] == "=") { i++; continue }
    if (w[i] ~ /^(if|then|elif|else|while|until|do|!|\{)$/) continue
    if (w[i] == "command" && w[i + 1] ~ /^-[vV]$/) return
    if (program(w[i]) ~ /^(rtk|proxy|env|command|sudo|exec|eval|time|nohup|g?timeout|nice|stdbuf|setsid|xargs|cmd)$/) { wrapped = 1; continue }
    if (!wrapped || w[i] !~ /^(-.*|\/\/?[A-Za-z]|[0-9.]+[smhd]?)$/) break
    if (w[i] ~ /^-[CIadgsu]$/ && w[i + 1] !~ /^-/ && program(w[i + 1]) !~ /^(git|gh)$/) i++
  }
  if (i > n) return

  if (program(w[i]) == "git") {
    # An expansion before the subcommand, as in `git "${opts[@]}" push`, can hold options.
    for (j = i + 1; j <= n && w[j] ~ /^(-|\$|\.\.\.)/; j++)
      if (w[j] ~ /^(-C|-c|--git-dir|--work-tree|--namespace|--config-env|--attr-source)$/) j++
    if (w[j] ~ /^(subtree|lfs)$/) while (j < n && w[j] != "push") j++
    if (w[j] ~ /^(push|send-pack)$/) hold(w, n, i)
    return
  }
  if (program(w[i]) != "gh") return

  for (j = i + 1; j <= n && verb == ""; j++) {
    if (w[j] ~ /^(-R|--repo)$/) j++
    else if (w[j] ~ /^(-R.+|--repo=.*|--help|--version)$/) continue
    # It may take the next word as its value, so the subcommand is uncertain.
    else if (w[j] ~ /^-/) unknown_flag = 1
    else if (group != "") verb = w[j]
    else {
      group = w[j]
      if (group == "api" || index(gh_groups, " " group " ")) break
    }
  }
  if (group == "") return
  if (unknown_flag && (verb != "" || group == "api" || index(gh_groups, " " group " "))) hold(w, n, i)

  if (group == "api") {
    for (j++; j <= n; j++) {
      if (match(w[j], /^(-i*X|--method)=?/)) {
        method = substr(w[j], RLENGTH + 1)
        if (method == "") method = w[++j]
        if (toupper(method) != "GET") write = 1
        continue
      }
      if (w[j] ~ /^(-i*[fF]|--field|--raw-field|--input)/) fields = 1
      if (w[j] ~ /^(-i*[fFHqtp]|--field|--raw-field|--input|--header|--jq|--template|--preview|--cache|--hostname)$/) j++
      else if (w[j] !~ /^-/ && endpoint == "") endpoint = w[j]
    }
    # A write has a method other than GET, or fields without an explicit GET
    # (gh switches to POST when fields are given). GraphQL always posts, so
    # only a mutation counts there.
    if (endpoint == "graphql" ? mutation : write || (fields && method == "")) hold(w, n, i)
    return
  }
  if (index(gh_groups, " " group " ")) return
  # With no subcommand, gh prints the help of a group it knows.
  if (verb == "" && index(gh_reads, " " group ":")) return
  if (w[j] ~ /^(--help|-h)$/) return
  if (verb ~ /^(deploy-key|autolink)$/) verb = verb ":" w[j]
  if (verb == "ls") verb = "list"
  if (!index(gh_reads, " " group ":" verb " ")) hold(w, n, i)
}

{
  line[NR] = $0
  if (tolower($0) ~ /mutation/) mutation = 1
}
END {
  read = 1
  for (k = 1; k <= NR; k++) {
    if (read <= heredocs) {
      text = line[k]
      if (tabs[read]) sub(/^\t+/, "", text)
      if (text == delimiter[read]) read++
      else if (!data[read]) classify_pieces(text)
    } else if (here_string == "") scan(line[k])
    else if (substr(line[k], 1, 2) == here_string) {
      here_string = ""
      scan(substr(line[k], 3))
    }
  }
  end_command()
  if (level || quote[0] != "" || read <= heredocs || here_string != "" || block_piped)
    for (k = 1; k <= NR; k++) {
      gsub(/["']/, "", line[k])
      classify_pieces(line[k])
    }
}
