"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import subprocess
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    errors=[]
    seen=set()

    def open_page():
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
        page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
        page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
        return page,page.locator

    page,L=open_page()

    def click(id):
        L('#'+id).click()

    def check_layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not page.evaluate("""[...document.querySelectorAll('button,select,input,textarea')].some(
        e=>e.offsetWidth>0 && !(e.textContent.trim() || e.labels?.length || e.getAttribute('aria-label')))""")
        assert not page.evaluate("""[...document.querySelectorAll('input,select,button')].some(
        e=>e.offsetWidth && !e.closest(".scroll,#canvas") && e.getBoundingClientRect().right > innerWidth+0.5)""")

    def ready():
        expect(L('#first')).to_have_text('1.60 m',timeout=15000)
        expect(L('#connected')).to_have_text('8,920')
        expect(L('#isolated')).to_have_text('1,725')
        expect(L('#num')).to_have_text('11')
        check_layout()

    def download(id):
        with page.expect_download() as d:
            click(id)
        return d.value.path().read_bytes()

    page.goto(url,wait_until='networkidle')
    ready()
    page.screenshot(path=out/f'en-{w}.png',full_page=True)
    click('lang')
    expect(L('h1')).to_contain_text('地形连通性')
    check_layout()
    page.screenshot(path=out/f'zh-{w}.png',full_page=True)
    assert json.loads(download('input'))==json.loads(get('examples/bay.json'))
    for button,cmd in [('asc','asc'),('report','solve'),('export','csv')]:
        assert download(button)==subprocess.check_output(['node',str(ROOT/'cli.mjs'),cmd,str(ROOT/'examples/bay.json')])
    click('guide')
    expect(L('#dialog')).to_be_visible()
    page.keyboard.press('Escape')
    click('jump')
    expect(L('#status')).to_have_text('已连通')
    click('below')
    expect(L('#status')).to_have_text('未连通')
    click('simulate')
    expect(L('#first')).to_have_text('1.66 m')
    click('simulate')
    L('#required').select_option('1520')
    click('lang')
    expect(L('#simulate')).to_have_text('Exclude R9 C81')
    click('simulate')
    expect(L('#first')).to_have_text('1.69 m')
    click('simulate')
    click('lang')
    click('diag')
    expect(L('#first')).to_have_text('1.58 m')
    click('reset')
    ready()
    L('#stage').press('ArrowRight')
    expect(L('#status')).to_have_text('已连通')
    L('#map').press('ArrowLeft')
    expect(L('#readout')).to_contain_text('R31 C21')
    L('#map').press('Enter')
    expect(L('#summary')).to_contain_text('B R31 C21')
    L('#row').fill('25')
    L('#col').fill('47')
    click('go')
    click('block')
    expect(L('#delta')).to_contain_text('R25 C47')
    click('reset')
    if w<=390:
        L('#map').tap()
    else:
        L('#map').click()
    click('source')
    assert json.loads(download('input'))['source']!=1949
    click('route')
    click('edit')
    L('#draft').fill('{}')
    click('apply')
    expect(L('#bad')).to_contain_text('width')
    L('#file').set_input_files(str(ROOT/'examples/pass.json'))
    expect(L('#draft')).to_have_value(get('examples/pass.json').decode())
    click('apply')
    expect(L('#first')).to_have_text('0.90 m')
    expect(L('#asc')).to_be_hidden()
    click('edit')
    L('#draft').fill('{"width":3,"height":1,"z":[0,null,0],"neighbors":4,"target":2,"source":0,"blocked":null}')
    click('apply')
    expect(L('#first')).to_have_text('无路径')
    expect(L('#jump')).to_be_disabled()
    click('lang')
    click('edit')
    grid=dict(width=512,height=512,z=[0]*512**2,neighbors=4,source=0,target=512**2-1,blocked=None)
    L('#file').set_input_files(dict(name='flat.json',mimeType='application/json',buffer=json.dumps(grid).encode()))
    page.wait_for_function("document.querySelector('#draft').value.length>500000")
    click('apply')
    expect(L('#connected')).to_have_text('262,144')
    check_layout()
    page.reload(wait_until='networkidle')
    ready()
    assert all(url+f in seen for f in WEB if f not in ('.nojekyll','LICENSE','index.html'))
    assert all(u.startswith(url) for u in seen),seen
    assert not errors,errors
    page.close()
    print('PASS',w,h,'EN ZH, block, diagonals, stage, keyboard, map, CSV ASC JSON parity, invalid, file, unreachable, 512², reload, console',flush=True)


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/silltrace/'
        else:
            stage=Path(temp)/'silltrace'
            stage.mkdir()
            for f in WEB:
                (stage/f).parent.mkdir(exist_ok=True,parents=True)
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/silltrace/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        if not args.live:
            p=browser.new_page()
            p.route('**/examples/bay.json',lambda route:route.fulfill(status=200,body='broken'))
            p.goto(url)
            expect(p.locator("#error")).to_contain_text("Grid unavailable")
            expect(p.locator('#first')).to_have_text('0.90 m')
            expect(p.locator('#reset')).to_be_disabled()
            p.locator('#edit').click()
            p.locator('#apply').click()
            p.unroute('**/examples/bay.json')
            p.reload()
            expect(p.locator('#first')).to_contain_text('1.60 m')
            p.close()
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
