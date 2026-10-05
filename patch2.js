const fs = require('fs');
const file = 'src/components/DashboardSearch.tsx';
let content = fs.readFileSync(file, 'utf8');

const target = `                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate font-medium text-bright hover:text-jade text-left">
                          {i.name}
                        </span>
                        <NoteTag note={i.note} />
                      </div>`;

const replacement = `                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={\`truncate font-medium text-left \${i.owned ? "text-bright" : "text-mute"} hover:text-jade\`}>
                          {i.name}
                        </span>
                        {!i.owned && (
                          <span className="rounded border border-ink-600 bg-ink-800 px-1 text-[9px] uppercase tracking-wide text-mute">
                            wishlist
                          </span>
                        )}
                        <NoteTag note={i.note} />
                      </div>`;

content = content.replace(target, replacement);

fs.writeFileSync(file, content);
