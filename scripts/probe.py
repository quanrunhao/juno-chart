import json,urllib.request,time
T={
 'bybit':'https://api.bybit.com/v5/market/kline?category=linear&symbol=BTCUSDT&interval=5&limit=3',
 'okx':'https://www.okx.com/api/v5/market/candles?instId=BTC-USDT-SWAP&bar=5m&limit=3',
 'bitget':'https://api.bitget.com/api/v2/mix/market/candles?symbol=BTCUSDT&productType=usdt-futures&granularity=5m&limit=3',
 'coinbase':'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300',
 'binance':'https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=5m&limit=3',
 'tg':'https://api.telegram.org/',
}
out={}
for k,u in T.items():
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=15)
        out[k]=[r.status,r.read(120).decode('utf8','ignore')]
    except Exception as e:
        out[k]=['ERR',str(e)[:120]]
json.dump(out,open('data/probe.json','w'),ensure_ascii=False,indent=1)
