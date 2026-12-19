<!-- Open WebUI v0.6.5, chat/MessageInput.svelte. Desktop bindings replace HTTP uploads,
     web search and server-side chat actions. See LICENSE.txt. -->
<script>
    import {onMount, tick} from 'svelte';
    let {view} = $props();
    let chatInputElement = $state();
    let isComposing = false;
    let prompt = $derived($view.prompt);
    let selected = $state(0);
    let dismissed = $state(null);
    let commands = $derived(prompt === dismissed ? [] : $view.commands);
    let highlighted = $derived(commands[selected] ?? commands[0]);
    $effect.pre(() => {
        if (prompt !== undefined) { dismissed = null; selected = 0; }
    });
    const manualSize = !CSS.supports('field-sizing', 'content');
    function resize(input) {
        if (!input || !manualSize) return;
        input.style.height = '';
        input.style.height = Math.min(input.scrollHeight,320)+'px';
    }
    $effect(() => {
        if (manualSize && prompt !== undefined) resize(chatInputElement);
    });
    onMount(() => {
        if (document.activeElement === document.body && chatInputElement.getClientRects().length) {
            chatInputElement.focus({preventScroll:true});
        }
    });
    async function choose(it) {
        $view.mention(it.insert);
        await tick();
        chatInputElement.focus();
    }
    function keydown(e) {
        if (isComposing || e.isComposing || e.keyCode === 229 || $view.preparing) return;
        const isCtrlPressed = e.ctrlKey || e.metaKey;
        if (isCtrlPressed && e.key.toLowerCase() === 's') {
            e.preventDefault();
            if (prompt.trim()) $view.save();
            return;
        }
        if (commands.length) {
            if (e.key === 'Escape') { dismissed = prompt; e.preventDefault(); return; }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                selected = (selected + (e.key === 'ArrowUp' ? -1 : 1) + commands.length) % commands.length;
                return;
            }
            if (!e.shiftKey && (e.key === 'Tab' || (e.key === 'Enter' && !isCtrlPressed))) {
                e.preventDefault();
                choose(highlighted);
                return;
            }
        }
        if (prompt === '' && e.key === 'ArrowUp' && !isCtrlPressed && !e.shiftKey && $view.previous) {
            e.preventDefault();
            $view.input($view.previous);
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!e.repeat) $view.submit();
        }
    }
</script>

<div id="chat-input-container" class="relative w-full ow-input">
    <div data-ark="banner"></div>
    {#if commands.length}
        <div id="commands-container" class="arkos-popover ow-commands" role="listbox" aria-label="Suggestions">
            {#each commands as cmd,i}
                <button type="button" id={'ow-choice-'+i} role="option" aria-selected={highlighted===cmd}
                    onclick={() => choose(cmd)}><strong>{cmd.label}</strong><span>{cmd.sub}</span></button>
            {/each}
        </div>
    {/if}
    <div class="voyager-composer">
        <div data-ark="attachments"></div>
        <textarea bind:this={chatInputElement} id="chat-input" aria-label="Message" aria-controls={commands.length ? 'commands-container' : undefined}
            rows="1" value={prompt} readonly={$view.preparing} placeholder={$view.placeholder}
            oncompositionstart={() => isComposing = true} oncompositionend={() => isComposing = false}
            onkeydown={keydown} oninput={e => $view.input(e.currentTarget.value)}
            onfocus={e => resize(e.currentTarget)} onpaste={e => {
                if (e.clipboardData?.files?.length) {
                    e.preventDefault();
                    if (!$view.preparing) $view.upload(e.clipboardData.files);
                }
            }}></textarea>
        <div data-ark="toolbar" class="composer-tools flex items-center justify-between gap-2"></div>
    </div>
    <div class="composer-meta flex items-center justify-between gap-2 px-1" data-ark="meta"></div>
</div>
