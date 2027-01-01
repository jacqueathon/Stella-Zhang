"""Run from repository root. Synthetic RPC, two isolated browser stores."""
from playwright.sync_api import sync_playwright
import os
from pathlib import Path
from urllib.parse import urlparse

server={'revision':0,'progress':None}
def rpc(req):
    if req:
        if req['p_expected']!=server['revision']:return {'conflict':True}
        server.update(revision=server['revision']+1,progress=req['p_progress'])
    return server

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    errors=[]
    assets=Path('dist').resolve()
    def mount(context=None):
        page=(context or browser.new_context()).new_page()
        page.set_default_timeout(4000)
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('dialog',lambda d:d.accept())
        page.expose_function('testRpc',rpc)
        def serve(route):
            path=(assets/urlparse(route.request.url).path.lstrip('/')).resolve()
            if assets in path.parents and path.is_file() and path.suffix=='.mjs':
                route.fulfill(body=path.read_text(),content_type='application/javascript')
            else:route.fulfill(status=404)
        page.route('**/*',serve)
        page.route('**/test-dashboard',lambda r:r.fulfill(content_type='text/html',body='<div id="account-panel"></div><div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>'))
        page.goto('http://127.0.0.1:8188/test-dashboard')
        page.evaluate("""async()=>{
          const app=await import('/app.mjs');
          const feed=async()=>({data:{rows:[{id:'ref',url:'https://jobs.lever.co/sample/post',title:'Analyst',employer:'Sample'}],employers:['Sample'],total:1}});
          await app.mountCustomer('test',{display_name:'Test',career_goal:'Analyse',skills:['SQL']},true,feed,null,null,null,null,window.testRpc);
        }""")
        page.wait_for_selector('[data-sync-panel]')
        return page
    def synced(page):
        page.wait_for_function("Array.from(document.querySelectorAll('[data-sync-panel]')).some(el=>el.textContent.includes('Progress synced'))")
    def nav(page,view):
        group={'jobs':'jobs','tasks':'tasks','progress':'tasks'}[view]
        page.click(f'.h-nav [data-menu="{group}"]')
        page.click(f'.h-nav [data-action=nav][data-view="{view}"]')
        page.wait_for_selector(f'#main[data-section="{view}"]')
    first=mount()
    synced(first)
    assert not first.locator('[data-sync=start]').count()
    assert first.locator('[data-sync=pause]').count()
    nav(first,'tasks')
    first.fill('#taskForm input[name=title]','Prepare portfolio')
    first.press('#taskForm input[name=title]','Enter')
    first.wait_for_selector('.task-title')
    nav(first,'jobs')
    first.click('.job-tabs [data-tab=feed]')
    first.click('[data-action=save-posting]')
    nav(first,'progress')
    first.select_option('[data-application]','Applied')
    synced(first)
    assert server['revision'] > 0
    assert server['progress']['leads']['posting:https://jobs.lever.co/sample/post']['application']=='Applied'
    second=mount()
    synced(second)
    nav(second,'progress')
    assert second.input_value('[data-application]')=='Applied'
    assert 'Analyst' in second.inner_text('body')
    nav(second,'tasks')
    second.wait_for_selector('#taskForm')
    assert 'Prepare portfolio' in second.inner_text('body')
    second.click('[data-task-toggle]')
    second.wait_for_timeout(1400)
    assert server['progress']['tasks'][0]['completed']
    first.locator('[data-sync=sync]').first.click()
    first.wait_for_timeout(300)
    nav(first,'tasks')
    first.click('[data-filter=completed]')
    first.wait_for_selector('.task-title')
    assert 'Prepare portfolio' in first.inner_text('body')
    first.locator('[data-sync=pause]').first.click()
    first.wait_for_selector('[data-sync=start]')
    first.click('[data-filter=all]')
    first.fill('#taskForm input[name=title]','Paused local task')
    first.press('#taskForm input[name=title]','Enter')
    first.wait_for_timeout(1300)
    assert not any(t['title']=='Paused local task' for t in server['progress']['tasks'])
    context=first.context
    first.close()
    first=mount(context)
    first.wait_for_selector('[data-sync=start]')
    assert 'Cloud sync paused' in first.inner_text('[data-sync-panel]')
    first.locator('[data-sync=start]').first.click()
    synced(first)
    assert any(t['title']=='Paused local task' for t in server['progress']['tasks'])
    second.locator('[data-sync=sync]').first.click()
    synced(second)
    nav(second,'tasks')
    assert 'Paused local task' in second.inner_text('body')
    assert not errors,errors
    print('Automatic browser sync, pause persistence and resume passed')
    browser.close()
