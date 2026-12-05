-- Shortcuts recorded in Rex, written the way a configuration file spells them.
-- Paste them into your init.lua, then use Reset All in Rex to clear them there.

rex.unbind("alt+cmd+up", "pane.focus.up")
rex.unbind("shift+cmd+left", "pane.split.left")
rex.unbind("shift+cmd+right", "pane.split.right")
rex.unbind("shift+cmd+up", "pane.split.up")
rex.unbind("shift+cmd+down", "pane.split.down")

rex.bind("ctrl+alt+left", "pane.split.left")
rex.bind("ctrl+alt+right", "pane.split.right")
rex.bind("ctrl+alt+up", "pane.split.up")
rex.bind("ctrl+alt+down", "pane.split.down")

-- Command palette: switch to a tab already in a project folder; else cd in place if the
-- current tab is at ~/, otherwise open a new tab there. Scans two levels deep under
-- ~/sites (~/sites/<group>/<project>), so new groups are picked up automatically.
rex.action{
  name     = "open_site",
  title    = "Open Site Directory…",
  category = "Projects",
  keywords = "project client site folder directory sdc home",
  run      = function(ctx, args)
    local root = os.getenv("HOME") .. "/sites"
    local r = rex.exec({ "find", "-L", root, "-mindepth", "2", "-maxdepth", "2",
                         "-type", "d", "-not", "-path", "*/.*", "-not", "-iname", "archive" })
    if r == nil or not r.ok then error("could not list " .. root, 0) end

    local paths = {}
    for path in r.stdout:gmatch("[^\n]+") do paths[#paths + 1] = path end
    -- Alphabetical by folder name (ties broken by full path), regardless of group.
    table.sort(paths, function(a, b)
      local an, bn = a:match("([^/]+)$"):lower(), b:match("([^/]+)$"):lower()
      if an ~= bn then return an < bn end
      return a:lower() < b:lower()
    end)

    local items = {}
    for _, path in ipairs(paths) do
      local group, name = path:match("^" .. root:gsub("%p", "%%%0") .. "/([^/]+)/([^/]+)$")
      if group then
        items[#items + 1] = {
          id       = path,
          title    = name,
          subtitle = "~/sites/" .. group,
          detail   = group,
          icon     = "folder",
        }
      end
    end

    local dir = rex.ui.pick{
      title       = "Open site",
      placeholder = "Filter directories",
      items       = items,
    }
    if dir == nil then return end

    -- If another tab already has a terminal in (or under) that directory, switch to it.
    -- The shell doesn't report its directory to Rex, so ask for the foreground process's cwd.
    -- A process's cwd is always the resolved path, so resolve symlinks in the picked
    -- directory (e.g. ~/sites/clients/foo -> somewhere else) before comparing.
    local terminal = "com.superlogical.terminal"
    local real = rex.exec({ "/bin/sh", "-c", 'cd "$1" && pwd -P', "sh", dir })
    local target = dir
    if real ~= nil and real.ok then
      target = real.stdout:gsub("%s+$", "")
    end
    local view = rex.session.view{}
    if view ~= nil then
      for _, w in ipairs(view.windows or {}) do
        for _, layer in ipairs(w.layers or {}) do
          for _, b in ipairs(layer.blocks or {}) do
            if b.creator_name == terminal then
              local proc = rex.block.call(terminal, "process", { block_id = b.block_id })
              local cwd = proc and proc.foreground and proc.foreground.cwd
              if cwd ~= nil and (cwd == target or cwd:sub(1, #target + 1) == target .. "/") then
                -- focus_block also makes the block's window the active one...
                rex.session.focus_block{ block_id = b.block_id }
                -- ...but the app puts focus back where it was when the palette closes, so
                -- also ask the client to show the tab once the action has returned.
                if ctx.session_id ~= nil then
                  pcall(rex.client.queue, "session.select",
                        { session_id = ctx.session_id, window_id = w.window_id })
                end
                return { window_id = w.window_id, switched = true }
              end
            end
          end
        end
      end
    end

    -- No tab is there yet. If the current pane is an idle shell sitting at ~/, reuse it
    -- (cd). Anywhere else, open a new tab so the current one isn't disturbed.
    local home = os.getenv("HOME")
    local shells = { zsh = true, bash = true, fish = true, sh = true, dash = true, nu = true }
    local reuse = false
    if ctx.block_id ~= nil then
      local proc = rex.block.call(terminal, "process", { block_id = ctx.block_id })
      local fg = proc and proc.foreground
      reuse = fg ~= nil and fg.cwd == home and shells[fg.name or ""] == true
    end

    if reuse then
      -- "\21" (Ctrl-U) clears anything already typed at the prompt first.
      local quoted = "'" .. dir:gsub("'", "'\\''") .. "'"
      local _, err = rex.block.call(terminal, "write", {
        block_id = ctx.block_id,
        data     = "\21cd " .. quoted .. "\r",
      })
      if err ~= nil then error(err, 0) end
      return { reused = true }
    end

    local w, err = rex.session.new_window{
      layout = rex.layout.block{
        flavor  = "com.superlogical.terminal.shell",
        options = { cwd = dir },
      },
    }
    if err ~= nil then error(err, 0) end
    return { window_id = w.window_id, new_tab = true }
  end,
}

rex.bind("cmd+o", "open_site")
