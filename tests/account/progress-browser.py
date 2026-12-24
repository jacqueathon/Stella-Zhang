"""Run from repository root. Synthetic RPC, two isolated browser stores."""
from playwright.sync_api import sync_playwright
import os
from pathlib import Path

server={'revision':0,'progress':None}
def rpc(req):
    if req:
        if req['p_expected']!=server['revision']:return {'conflict':True}
        server.update(revision=server['revision']+1,progress=req['p_progress'])
    return server

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    errors=[]
    def mount():
        page=browser.new_context().new_page()
        page.set_default_timeout(4000)
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('dialog',lambda d:d.accept())
        page.expose_function('testRpc',rpc)
        def serve(route):
            path=Path('dist',route.request.url.split('/')[-1])
            if '/account/' in route.request.url:path=Path('dist/account',path.name)
            if '/newsroom/' in route.request.url:path=Path('dist/newsroom',path.name)
            if path.is_file() and path.suffix=='.mjs':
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
        page.wait_for_selector('[data-sync=start]')
        return page
    first=mount()
    first.click('[data-view=tasks]')
    first.fill('#taskForm input[name=title]','Prepare portfolio')
    first.press('#taskForm input[name=title]','Enter')
    first.wait_for_selector('.task-title')
    first.click('[data-view=jobs]')
    first.click('[data-tab=feed]')
    first.click('[data-action=save-posting]')
    first.click('[data-view=progress]')
    first.select_option('[data-application]','Applied')
    first.wait_for_timeout(250)
    assert not server['revision']
    first.locator('[data-sync=start]').first.click()
    first.wait_for_selector('[data-sync=sync]')
    second=mount()
    second.locator('[data-sync=start]').first.click()
    second.wait_for_selector('[data-sync=sync]')
    second.click('[data-view=progress]')
    assert second.input_value('[data-application]')=='Applied'
    assert 'Analyst' in second.inner_text('body')
    second.click('[data-view=tasks]')
    second.wait_for_selector('#taskForm')
    assert 'Prepare portfolio' in second.inner_text('body')
    second.click('[data-task-toggle]')
    second.wait_for_timeout(1400)
    assert server['progress']['tasks'][0]['completed']
    first.locator('[data-sync=sync]').first.click()
    first.wait_for_timeout(300)
    first.click('[data-view=tasks]')
    first.click('[data-filter=completed]')
    first.wait_for_selector('.task-title')
    assert 'Prepare portfolio' in first.inner_text('body')
    assert not errors,errors
    print('Browser sync passed')
    browser.close()
